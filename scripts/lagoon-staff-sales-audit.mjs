/**
 * Audit Lagoon verkoop-per-medewerker toewijzing.
 * node scripts/lagoon-staff-sales-audit.mjs
 */
import { readFileSync } from 'fs'
import { createClient } from '@supabase/supabase-js'
import {
  lagoonStaffSalesOpeningHours,
  lagoonStaffSalesOrdersForDate,
} from '../src/lib/lagoon-staff-sales.ts'
import {
  lagoonStaffSalesScanBounds,
  staffSalesDayTotal,
  buildStaffSalesDayLines,
  staffSalesVisibleRange,
} from '../src/lib/kassa-staff-sales-day.ts'
import { lagoonStaffSalesBusinessDay } from '../src/lib/lagoon-staff-sales.ts'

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

async function fetchPool(sb, slug, startUTC, endUTC) {
  const rows = []
  let from = 0
  for (;;) {
    const { data, error } = await sb
      .from('orders')
      .select('id,total,created_at,kassa_staff_id')
      .eq('tenant_slug', slug)
      .eq('payment_status', 'paid')
      .not('kassa_staff_id', 'is', null)
      .gte('created_at', startUTC)
      .lte('created_at', endUTC)
      .order('created_at', { ascending: true })
      .range(from, from + 999)
    if (error) throw error
    rows.push(...(data || []))
    if (!data || data.length < 1000) break
    from += 1000
  }
  return rows
}

function screenTotal(rows, ymd) {
  const dayRows = lagoonStaffSalesOrdersForDate(rows, ymd, [])
  return {
    count: dayRows.length,
    total: staffSalesDayTotal(
      buildStaffSalesDayLines(
        [],
        [],
        dayRows.map((r) => ({ staffId: r.kassa_staff_id, total: r.total })),
      ),
    ),
  }
}

async function main() {
  const env = loadEnv()
  const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const hours = lagoonStaffSalesOpeningHours()
  const today = '2026-12-15'
  const { minYmd } = staffSalesVisibleRange(today)
  const startUTC = lagoonStaffSalesScanBounds(minYmd).startUTC
  const endUTC = lagoonStaffSalesScanBounds(today).endUTC
  const rows = await fetchPool(sb, 'thelagoon', startUTC, endUTC)

  const dates = [
    '2025-11-06',
    '2025-11-14',
    '2025-11-15',
    '2025-11-27',
    '2025-11-28',
    '2025-11-29',
    '2026-11-27',
    '2026-11-28',
    '2026-11-29',
  ]
  console.log('Hours:', hours.filter((h) => h.is_open).map((h) => `${h.day_of_week}:${h.open_time}-${h.close_time}`))
  console.log('Pool:', rows.length)
  for (const d of dates) {
    const sc = screenTotal(rows, d)
    let labelSum = 0
    let labelCount = 0
    for (const r of rows) {
      if (lagoonStaffSalesBusinessDay(String(r.created_at), hours) === d) {
        labelSum += Number(r.total || 0)
        labelCount++
      }
    }
    console.log(
      d,
      'screen',
      sc.total.toFixed(2),
      `(${sc.count})`,
      'shiftLabel',
      labelSum.toFixed(2),
      `(${labelCount})`,
      Math.abs(sc.total - labelSum) > 0.01 ? 'DIFF' : 'ok',
    )
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})