import { getBelgiumWeekdayMon0 } from '@/lib/belgium-date-bounds'
import {
  orderCountsTowardRevenueAndZReport,
  type Order,
} from '@/lib/admin-api-order-helpers'
import { resolveTenantFiscalDay } from '@/lib/lagoon-fiscal-day'
import type { TenantHourRow } from '@/lib/tenant-business-day'
import type { SalesReportQuery } from '@/lib/sales-report/types'

/** Zelfde fiscale dag-filter als productregels / BTW-subtotalen. */
export function salesReportOrderInPeriod(
  order: Order,
  tenantSlug: string,
  hours: TenantHourRow[],
  query: Pick<SalesReportQuery, 'from' | 'to' | 'weekday' | 'staffId'>,
): boolean {
  if (!orderCountsTowardRevenueAndZReport(order)) return false
  const created = String(order.created_at || '')
  const fiscal = resolveTenantFiscalDay(tenantSlug, created, hours)
  if (!fiscal || fiscal < query.from || fiscal > query.to) return false
  const staffOnOrder = String((order as { kassa_staff_id?: string | null }).kassa_staff_id || '')
  if (query.staffId && staffOnOrder !== query.staffId) return false
  if (query.weekday != null) {
    const [y, m, d] = fiscal.split('-').map(Number)
    const dow = getBelgiumWeekdayMon0(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)))
    if (dow !== query.weekday) return false
  }
  return true
}