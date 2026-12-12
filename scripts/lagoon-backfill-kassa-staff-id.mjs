/**
 * The Lagoon: vul orders.kassa_staff_id aan vanaf een datum (betaald, nog leeg).
 * Koppeling: kloksessie waar clock_in <= bon <= clock_out (één match vereist).
 *
 *   node scripts/lagoon-backfill-kassa-staff-id.mjs           # dry-run
 *   node scripts/lagoon-backfill-kassa-staff-id.mjs --apply     # schrijven
 */
import { readFileSync } from 'fs'
import { createClient } from '@supabase/supabase-js'

const TENANT = 'thelagoon'
const SINCE_YMD = '2026-12-03'
const apply = process.argv.includes('--apply')

const env = Object.fromEntries(
  readFileSync('.env.local', 'utf8')
    .split('\n')
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => {
      const i = l.indexOf('=')
      let v = l.slice(i + 1).trim()
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
      return [l.slice(0, i).trim(), v]
    }),
)
const url = env.NEXT_PUBLIC_SUPABASE_URL
const key = env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) {
  console.error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY ontbreekt in .env.local')
  process.exit(1)
}
const sb = createClient(url, key, { auth: { persistSession: false } })

const sinceIso = `${SINCE_YMD}T00:00:00+01:00`
const orders = []
let from = 0
for (;;) {
  const { data, error } = await sb
    .from('orders')
    .select('id, created_at, order_number, total')
    .eq('tenant_slug', TENANT)
    .eq('payment_status', 'paid')
    .gte('created_at', sinceIso)
    .is('kassa_staff_id', null)
    .order('created_at', { ascending: true })
    .range(from, from + 499)
  if (error) {
    console.error(error.message)
    process.exit(1)
  }
  orders.push(...(data || []))
  if (!data || data.length < 500) break
  from += 500
}

const { data: sessions, error: sessErr } = await sb
  .from('staff_clock_sessions')
  .select('id, staff_id, clock_in_at, clock_out_at')
  .eq('tenant_slug', TENANT)
  .gte('clock_in_at', new Date(new Date(sinceIso).getTime() - 24 * 3600 * 1000).toISOString())
  .order('clock_in_at', { ascending: true })
if (sessErr) {
  console.error(sessErr.message)
  process.exit(1)
}

function sessionsForOrder(createdAt) {
  const t = new Date(createdAt).getTime()
  if (!Number.isFinite(t)) return []
  return (sessions || []).filter((s) => {
    const inn = new Date(s.clock_in_at).getTime()
    const outRaw = s.clock_out_at
    const out = outRaw ? new Date(outRaw).getTime() : Date.now()
    return Number.isFinite(inn) && t >= inn && t <= out
  })
}

let matched = 0
let skipped = 0
const updates = []

for (const order of orders) {
  const hits = sessionsForOrder(order.created_at)
  if (hits.length !== 1) {
    skipped++
    if (hits.length > 1) {
      console.log('meerdere sessies', order.order_number, order.created_at, hits.length)
    }
    continue
  }
  matched++
  updates.push({ id: order.id, kassa_staff_id: hits[0].staff_id })
}

console.log(
  `vanaf ${SINCE_YMD}: ${orders.length} betaalde bonnen zonder verkoper, ${matched} uniek te koppelen, ${skipped} overgeslagen`,
)
console.log(apply ? '→ schrijven…' : '→ dry-run (geen wijzigingen). Gebruik --apply om te schrijven.')

if (apply) {
  for (const row of updates) {
    const { error } = await sb.from('orders').update({ kassa_staff_id: row.kassa_staff_id }).eq('id', row.id).eq('tenant_slug', TENANT)
    if (error) {
      console.error('update', row.id, error.message)
      process.exit(1)
    }
  }
  console.log('klaar, bijgewerkt:', updates.length)
}