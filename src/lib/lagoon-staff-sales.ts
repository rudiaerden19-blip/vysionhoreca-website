import type { SupabaseClient } from '@supabase/supabase-js'
import {
  addDaysToBelgiumYMD,
  getBelgiumDateString,
  getBelgiumTimeHM,
  getBelgiumWeekdayMon0,
} from '@/lib/belgium-date-bounds'
import { lagoonStaffSalesScanBounds, staffSalesVisibleRange } from '@/lib/kassa-staff-sales-day'
import { formatTimeShort, toMinutes } from '@/lib/opening-hours-window'
import { overnightServiceClose, type TenantHourRow } from '@/lib/tenant-business-day'

const PAGE = 1000

/**
 * The Lagoon — Hub-avondshift (alleen dit scherm / API, geen andere tenants).
 * Do–za: 18:00 t/m na middernacht (sluit ±02:00). Vrij–za stonden fout op 21:00 in fallback.
 */
const LAGOON_STAFF_SALES_HOURS_FALLBACK: TenantHourRow[] = [
  { day_of_week: 0, is_open: false, open_time: '09:00', close_time: '22:00' },
  { day_of_week: 1, is_open: false, open_time: '09:00', close_time: '22:00' },
  { day_of_week: 2, is_open: false, open_time: '09:00', close_time: '22:00' },
  { day_of_week: 3, is_open: true, open_time: '18:00', close_time: '02:00' },
  { day_of_week: 4, is_open: true, open_time: '18:00', close_time: '02:00' },
  { day_of_week: 5, is_open: true, open_time: '18:00', close_time: '02:00' },
  { day_of_week: 6, is_open: false, open_time: '09:00', close_time: '22:00' },
]

/** Vaste Lagoon-uren voor verkoop per medewerker — niet uit DB (andere tenants ongewijzigd). */
export function lagoonStaffSalesOpeningHours(_dbHours?: TenantHourRow[]): TenantHourRow[] {
  return LAGOON_STAFF_SALES_HOURS_FALLBACK
}

function lagoonHoursForYmd(ymd: string, hours: TenantHourRow[]): TenantHourRow | undefined {
  const [y, m, d] = ymd.split('-').map(Number)
  const dow = getBelgiumWeekdayMon0(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)))
  return hours.find((h) => h.day_of_week === dow)
}

/**
 * Eén shift-label per bon: [datum D 18:00, D+1 sluiting) + spill vóór sluiting → D.
 * Geen brede UTC-vensters (die twee avonden op één dag konden optellen).
 */
export function lagoonStaffSalesBusinessDay(createdAt: string, hours = lagoonStaffSalesOpeningHours()): string | null {
  const t = new Date(createdAt)
  if (Number.isNaN(t.getTime())) return null
  const ymd = getBelgiumDateString(t)
  const minutes = toMinutes(getBelgiumTimeHM(t))

  const prev = addDaysToBelgiumYMD(ymd, -1)
  const prevClose = overnightServiceClose(lagoonHoursForYmd(prev, hours))
  if (prevClose && minutes < toMinutes(prevClose)) {
    return prev
  }

  const today = lagoonHoursForYmd(ymd, hours)
  if (today?.is_open && today.open_time) {
    const openMin = toMinutes(formatTimeShort(today.open_time))
    if (minutes >= openMin) return ymd
  }

  return null
}

export type LagoonStaffSalesOrderRow = {
  created_at?: string | null
  kassa_staff_id?: string | null
  total?: number | null
}

export function lagoonStaffSalesOrdersForDate<T extends LagoonStaffSalesOrderRow>(
  rows: T[],
  dateYmd: string,
  _dbHours: TenantHourRow[],
): T[] {
  const hours = lagoonStaffSalesOpeningHours()
  return rows.filter((row) => {
    const stamp = String(row.created_at ?? '').trim()
    if (!stamp) return false
    return lagoonStaffSalesBusinessDay(stamp, hours) === dateYmd
  })
}

/** 30 dagen betaalde Lagoon-bonnen met verkoper — één pool, geen per-dag SQL-filter. */
export async function fetchLagoonPaidStaffOrderPool(
  supabase: SupabaseClient,
  tenantSlug: string,
  todayYmd: string,
): Promise<LagoonStaffSalesOrderRow[] | { error: string }> {
  const { minYmd } = staffSalesVisibleRange(todayYmd)
  const startUTC = lagoonStaffSalesScanBounds(minYmd).startUTC
  const endUTC = lagoonStaffSalesScanBounds(todayYmd).endUTC
  const rows: LagoonStaffSalesOrderRow[] = []
  let from = 0
  for (;;) {
    const { data, error } = await supabase
      .from('orders')
      .select('kassa_staff_id, total, created_at')
      .eq('tenant_slug', tenantSlug)
      .eq('payment_status', 'paid')
      .not('kassa_staff_id', 'is', null)
      .gte('created_at', startUTC)
      .lte('created_at', endUTC)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) return { error: error.message }
    rows.push(...((data || []) as LagoonStaffSalesOrderRow[]))
    if (!data || data.length < PAGE) break
    from += PAGE
  }
  return rows
}