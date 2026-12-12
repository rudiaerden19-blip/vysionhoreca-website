import type { SupabaseClient } from '@supabase/supabase-js'
import { lagoonStaffSalesScanBounds, staffSalesVisibleRange } from '@/lib/kassa-staff-sales-day'
import { getTenantBusinessDayBounds, type TenantHourRow } from '@/lib/tenant-business-day'

const PAGE = 1000

/**
 * The Lagoon productie-uren (do–za avond tot ±02:00). Als Supabase op Vercel geen
 * openingsuren teruggeeft, blijft verkoop per medewerker op €0 — vandaar fallback.
 */
const LAGOON_STAFF_SALES_HOURS_FALLBACK: TenantHourRow[] = [
  { day_of_week: 0, is_open: false, open_time: '09:00', close_time: '22:00' },
  { day_of_week: 1, is_open: false, open_time: '09:00', close_time: '22:00' },
  { day_of_week: 2, is_open: false, open_time: '09:00', close_time: '22:00' },
  { day_of_week: 3, is_open: true, open_time: '18:30', close_time: '02:00' },
  { day_of_week: 4, is_open: true, open_time: '21:00', close_time: '02:00' },
  { day_of_week: 5, is_open: true, open_time: '21:00', close_time: '02:00' },
  { day_of_week: 6, is_open: false, open_time: '09:00', close_time: '22:00' },
]

/** Vaste Lagoon-uren voor dit scherm — geen DB (Vercel gaf anders €0 op sommige dagen). */
export function lagoonStaffSalesOpeningHours(_dbHours?: TenantHourRow[]): TenantHourRow[] {
  return LAGOON_STAFF_SALES_HOURS_FALLBACK
}

export type LagoonStaffSalesOrderRow = {
  created_at?: string | null
  kassa_staff_id?: string | null
  total?: number | null
}

/**
 * Zelfde shift-UTC-venster als Z-rapport / kasboek (getTenantBusinessDayBounds).
 * Geen losse businessDay-filter meer — die gaf op productie halve of €0 dagen.
 */
export function lagoonStaffSalesOrdersForDate<T extends LagoonStaffSalesOrderRow>(
  rows: T[],
  dateYmd: string,
  dbHours: TenantHourRow[],
): T[] {
  const hours = lagoonStaffSalesOpeningHours()
  const { startUTC, endUTC } = getTenantBusinessDayBounds(dateYmd, hours)
  const startMs = new Date(startUTC).getTime()
  const endMs = new Date(endUTC).getTime()
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs > endMs) return []

  return rows.filter((row) => {
    const stamp = String(row.created_at ?? '').trim()
    if (!stamp) return false
    const t = new Date(stamp).getTime()
    return Number.isFinite(t) && t >= startMs && t <= endMs
  })
}

/** 30 dagen betaalde Lagoon-bonnen met verkoper — één pool, geen per-dag SQL-filter (productie-bug). */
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