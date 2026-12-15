import {
  getDateBoundsForBelgium,
  getBelgiumDateString,
} from '@/lib/belgium-date-bounds'
import {
  isActiveTenantOrderStatus,
  orderCountsTowardRevenueAndZReport,
  shopMustHideUnpaidOnlineWebshopOrder,
  type Order,
} from '@/lib/admin-api-order-helpers'
import type { DashboardStats } from '@/lib/omzet-dashboard-types'
import type { OmzetDashboardRecentOrder } from '@/lib/omzet-dashboard-cache'
import {
  aggregateRevenueByFiscalDay,
  getCurrentFiscalReportDate,
  getDashboardFiscalPeriodStats,
} from '@/lib/revenue-fiscal-stats'
import type { TenantHourRow } from '@/lib/tenant-business-day'
import type { ResolveFiscalDayFn } from '@/lib/revenue-fiscal-stats'

export function buildOmzetDashboardFromOrders(
  orders: Order[],
  hours: TenantHourRow[],
  now: Date,
  fiscalToday: string,
  reviews: { rating: number }[] | null,
  includeMonthTotals: boolean,
  resolveFiscalDay?: ResolveFiscalDayFn,
): { stats: DashboardStats; recentOrders: OmzetDashboardRecentOrder[] } {
  const brusselsToday = getBelgiumDateString(now)
  const { startUTC: pendingSinceUtc } = getDateBoundsForBelgium(brusselsToday)

  const fiscalStats = getDashboardFiscalPeriodStats(orders, now, hours, resolveFiscalDay)

  let monthOrdersCount = 0
  let monthRevenue = 0
  if (includeMonthTotals) {
    const monthPrefix = fiscalToday.slice(0, 7)
    const byDay = aggregateRevenueByFiscalDay(
      orders,
      orderCountsTowardRevenueAndZReport,
      hours,
      resolveFiscalDay,
    )
    for (const [ymd, totals] of byDay) {
      if (!ymd.startsWith(monthPrefix)) continue
      monthOrdersCount += totals.orders
      monthRevenue += totals.revenue
    }
    monthRevenue = Math.round(monthRevenue * 100) / 100
  }

  const pendingOrders = orders.filter((o) => {
    if (!isActiveTenantOrderStatus(o.status)) return false
    if (shopMustHideUnpaidOnlineWebshopOrder(o)) return false
    if (!o.created_at) return false
    return new Date(o.created_at) >= new Date(pendingSinceUtc)
  }).length

  const recentOrders = orders
    .filter((o) => !shopMustHideUnpaidOnlineWebshopOrder(o))
    .slice(-5)
    .reverse()
    .map((o) => ({
      id: o.id!,
      order_number:
        o.order_number != null ? String(o.order_number) : `#${(o.id || '').slice(-4)}`,
      customer_name: o.customer_name || 'Onbekend',
      total: o.total || 0,
      status: o.status || 'new',
      created_at: o.created_at || '',
    }))

  const totalReviews = reviews?.length || 0
  const averageRating =
    totalReviews > 0 ? reviews!.reduce((sum, r) => sum + r.rating, 0) / totalReviews : 0

  return {
    stats: {
      todayOrders: fiscalStats.todayOrders,
      todayRevenue: fiscalStats.todayRevenue,
      yesterdayOrders: fiscalStats.yesterdayOrders,
      yesterdayRevenue: fiscalStats.yesterdayRevenue,
      weekOrders: fiscalStats.weekOrders,
      weekRevenue: fiscalStats.weekRevenue,
      monthOrders: monthOrdersCount,
      monthRevenue,
      pendingOrders,
      averageRating: Math.round(averageRating * 10) / 10,
      totalReviews,
    },
    recentOrders,
  }
}

export { getCurrentFiscalReportDate }