import { businessDayForOrder, getTenantBusinessDayBounds, type TenantHourRow } from '@/lib/tenant-business-day'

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

export function lagoonStaffSalesOpeningHours(dbHours: TenantHourRow[]): TenantHourRow[] {
  if (!dbHours.length) return LAGOON_STAFF_SALES_HOURS_FALLBACK
  const byDow = new Map(dbHours.map((row) => [row.day_of_week, row]))
  return LAGOON_STAFF_SALES_HOURS_FALLBACK.map((fallback) => {
    const fromDb = byDow.get(fallback.day_of_week)
    if (fromDb?.is_open) return fromDb
    return fromDb ?? fallback
  })
}

export type LagoonStaffSalesOrderRow = {
  created_at?: string | null
  kassa_staff_id?: string | null
  total?: number | null
}

/** Zelfde toewijzing als Z-rapport/fiscale dag; anders shift-UTC-venster (geen €0 meer door lege uren). */
export function lagoonStaffSalesOrdersForDate<T extends LagoonStaffSalesOrderRow>(
  rows: T[],
  dateYmd: string,
  dbHours: TenantHourRow[],
): T[] {
  const hours = lagoonStaffSalesOpeningHours(dbHours)
  const withStamp = rows.filter((row) => {
    const stamp = String(row.created_at ?? '').trim()
    if (!stamp) return false
    return businessDayForOrder(stamp, hours) === dateYmd
  })
  if (withStamp.length > 0) return withStamp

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