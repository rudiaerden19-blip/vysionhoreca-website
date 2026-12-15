/**
 * Lagoon: dagtotalen = exact wat /api/kassa/staff-sales teruggeeft.
 * node scripts/lagoon-daily-sales-verify.mjs
 */
import { readFileSync } from 'fs'
import { createClient } from '@supabase/supabase-js'
import {
  lagoonStaffSalesOpeningHours,
  lagoonStaffSalesOrdersForDate,
  fetchLagoonPaidStaffOrderPool,
} from '../src/lib/lagoon-staff-sales.ts'
import {
  resolveStaffSalesWindow,
  buildStaffSalesDayLines,
  staffSalesDayTotal,
  staffSalesVisibleRange,
} from '../src/lib/kassa-staff-sales-day.ts'
import { addDaysToBelgiumYMD, getBelgiumDateString } from '../src/lib/belgium-date-bounds.ts'
import { isTheLagoonTenant } from '../src/lib/lagoon-kitchen-screen.ts'

function loadEnv() {
  return Object.fromEntries(
    readFileSync('.env.local', 'utf8')
      .split('\n')
      .filter((l) => l && !l.startsWith('#') && l.includes('='))
      .map((l) => {
        const i = l.indexOf('=')
        let v = l.slice(i + 1).trim()
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))
          v = v.slice(1, -1)
        return [l.slice(0, i).trim(), v]
      }),
  )
}

async function staffSalesDay(sb, tenantSlug, dateYmd, now) {
  const lagoon = isTheLagoonTenant(tenantSlug)
  const hours = lagoonStaffSalesOpeningHours()
  const window = resolveStaffSalesWindow({ requestedYmd: dateYmd, now, lagoon, hours })
  if (!window) return null

  const pool = await fetchLagoonPaidStaffOrderPool(sb, tenantSlug, window.today)
  if ('error' in pool) throw new Error(pool.error)

  const counted = lagoonStaffSalesOrdersForDate(pool, window.date, [])
  const { data: activeRows } = await sb
    .from('staff')
    .select('id, name')
    .eq('tenant_slug', tenantSlug)
    .eq('is_active', true)

  const activeStaff = (activeRows || []).map((r) => ({ id: String(r.id), name: String(r.name ?? '') }))
  const lines = buildStaffSalesDayLines(
    activeStaff,
    [],
    counted.map((r) => ({ staffId: r.kassa_staff_id, total: r.total })),
  )
  return {
    date: window.date,
    dayTotal: staffSalesDayTotal(lines),
    orderCount: counted.length,
    staffWithSales: lines.filter((l) => l.total > 0).length,
  }
}

async function main() {
  const env = loadEnv()
  const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const tenant = 'thelagoon'
  const now = new Date()

  const { data: settings } = await sb
    .from('tenant_settings')
    .select('kassa_staff_clock_enabled')
    .eq('tenant_slug', tenant)
    .maybeSingle()

  const maxYmd =
    resolveStaffSalesWindow({
      requestedYmd: getBelgiumDateString(now),
      now,
      lagoon: true,
      hours: lagoonStaffSalesOpeningHours(),
    })?.today ?? getBelgiumDateString(now)
  const { minYmd } = staffSalesVisibleRange(maxYmd)

  console.log('thelagoon — verkoop per medewerker (dagtotalen, productie DB)')
  console.log('Picker:', minYmd, 't/m', maxYmd)
  console.log('Inklokken aan:', settings?.kassa_staff_clock_enabled ? 'ja' : 'NEE')
  console.log('')
  console.log('datum        EUR        bonnen  medewerkers met verkoop')
  console.log('----------  ----------  ------  ---------------------------')

  const days = []
  for (let d = minYmd; d <= maxYmd; d = addDaysToBelgiumYMD(d, 1)) {
    const r = await staffSalesDay(sb, tenant, d, now)
    if (!r || r.dayTotal <= 0) continue
    days.push(r)
    console.log(
      r.date,
      r.dayTotal.toFixed(2).padStart(10),
      String(r.orderCount).padStart(6),
      String(r.staffWithSales).padStart(6),
    )
  }

  // elke bon max 1 dag
  const pool = await fetchLagoonPaidStaffOrderPool(sb, tenant, maxYmd)
  let doubles = 0
  for (const row of pool) {
    let n = 0
    for (let d = minYmd; d <= maxYmd; d = addDaysToBelgiumYMD(d, 1)) {
      if (lagoonStaffSalesOrdersForDate([row], d, []).length) n++
    }
    if (n > 1) doubles++
  }

  const sum = days.reduce((s, d) => s + d.dayTotal, 0)
  console.log('')
  console.log('Dagen met omzet:', days.length)
  console.log('Som dagtotalen:', sum.toFixed(2))
  console.log('Bonnen dubbel op 2 dagen:', doubles, doubles === 0 ? 'OK' : 'FOUT')
  console.log('')
  console.log('Controle WhatsApp (aparte avonden, niet optellen op 1 regel):')
  for (const d of ['2026-12-11', '2026-12-12']) {
    const r = await staffSalesDay(sb, tenant, d, now)
    console.log(' ', d, '→', r ? 'EUR ' + r.dayTotal.toFixed(2) : 'n/a')
  }
  const a = await staffSalesDay(sb, tenant, '2026-12-11', now)
  const b = await staffSalesDay(sb, tenant, '2026-12-12', now)
  if (a && b) {
    console.log('  Som 11+12 dec:', (a.dayTotal + b.dayTotal).toFixed(2), '(was fout als één dag 6102)')
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})