import { getBelgiumWeekdayMon0 } from '@/lib/belgium-date-bounds'
import {
  orderCountsTowardRevenueAndZReport,
  type Order,
} from '@/lib/admin-api-order-helpers'
import { resolveTenantFiscalDay } from '@/lib/lagoon-fiscal-day'
import type { TenantHourRow } from '@/lib/tenant-business-day'
import type { ZaakAnalyticsYmdRange } from '@/lib/zaak-analytics/period'

/**
 * Zaak analytics: altijd fiscale kassadag (open → sluit, ook na middernacht = zelfde dag).
 * Zelfde regels als Z-rapport, verkooprapport en omzet — geen kalendermiddernacht.
 */
export function zaakAnalyticsFiscalDayForOrder(
  tenantSlug: string,
  createdAt: string,
  hours: TenantHourRow[],
): string | null {
  return resolveTenantFiscalDay(tenantSlug, createdAt, hours)
}

export function zaakAnalyticsFiscalWeekdayMon0(fiscalYmd: string): number {
  const [y, m, d] = fiscalYmd.split('-').map(Number)
  return getBelgiumWeekdayMon0(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)))
}

export function zaakAnalyticsOrderInFiscalRange(
  order: Order,
  tenantSlug: string,
  hours: TenantHourRow[],
  range: ZaakAnalyticsYmdRange,
  weekdays: number[] | null,
): boolean {
  if (!orderCountsTowardRevenueAndZReport(order)) return false
  const fiscal = zaakAnalyticsFiscalDayForOrder(
    tenantSlug,
    String(order.created_at || ''),
    hours,
  )
  if (!fiscal || fiscal < range.startYmd || fiscal > range.endYmd) return false
  if (weekdays && weekdays.length > 0 && weekdays.length < 7) {
    const dow = zaakAnalyticsFiscalWeekdayMon0(fiscal)
    if (!weekdays.includes(dow)) return false
  }
  return true
}