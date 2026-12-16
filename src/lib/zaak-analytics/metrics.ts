import {
  distributeOrderPaymentForZRaport,
  orderCountsTowardRevenueAndZReport,
  type Order,
} from '@/lib/admin-api-order-helpers'
import {
  addDaysToBelgiumYMD,
  getBelgiumDateString,
  getBelgiumTimeHM,
  getBelgiumWeekdayMon0,
} from '@/lib/belgium-date-bounds'
import type { ZaakAnalyticsInterval, ZaakAnalyticsYmdRange } from '@/lib/zaak-analytics/period'
import { zaakAnalyticsOrderInYmdRange } from '@/lib/zaak-analytics/period'

export type ZaakAnalyticsPeriodMetrics = {
  grossSales: number
  orderCount: number
  avgOrder: number
  covers: number
  avgCover: number
  ordersWithoutCovers: number
  compensations: number
  discounts: number
  sales: number
  taxes: number
  netSales: number
  serviceCharges: number
  paymentsCash: number
  paymentsCard: number
  paymentsOnline: number
  refunds: number
  losses: number
  tips: number
  cancellations: number
  unpaidStartAmount: number
  unpaidStartOrders: number
}

export type ZaakAnalyticsChartPoint = {
  key: string
  label: string
  current: number
  previous: number
}

const round2 = (n: number) => Math.round(n * 100) / 100

function isCoverOrder(o: Order): boolean {
  return String(o.order_type || '').toUpperCase() === 'DINE_IN' && o.table_number != null && String(o.table_number).trim() !== ''
}

export function zaakAnalyticsFilterOrders(
  orders: Order[],
  range: ZaakAnalyticsYmdRange,
  weekdays: number[] | null,
): Order[] {
  return orders.filter((o) => {
    if (!orderCountsTowardRevenueAndZReport(o)) return false
    if (!zaakAnalyticsOrderInYmdRange(o.created_at, range)) return false
    if (weekdays && weekdays.length > 0 && weekdays.length < 7) {
      const wd = getBelgiumWeekdayMon0(new Date(o.created_at || ''))
      if (!weekdays.includes(wd)) return false
    }
    return true
  })
}

export function zaakAnalyticsComputeMetrics(orders: Order[]): ZaakAnalyticsPeriodMetrics {
  let grossSales = 0
  let discounts = 0
  let taxes = 0
  let compensations = 0
  let serviceCharges = 0
  let paymentsCash = 0
  let paymentsCard = 0
  let paymentsOnline = 0
  let covers = 0
  let ordersWithoutCovers = 0

  for (const o of orders) {
    grossSales += Number(o.total) || 0
    discounts += Number(o.discount_amount) || 0
    taxes += Number(o.tax) || 0
    const split = distributeOrderPaymentForZRaport(o)
    paymentsCash += split.cash
    paymentsCard += split.card
    paymentsOnline += split.online
    if (isCoverOrder(o)) covers += 1
    else ordersWithoutCovers += 1
  }

  const orderCount = orders.length
  const sales = round2(grossSales - discounts)
  const netSales = round2(sales - taxes)

  return {
    grossSales: round2(grossSales),
    orderCount,
    avgOrder: orderCount > 0 ? round2(grossSales / orderCount) : 0,
    covers,
    avgCover: covers > 0 ? round2(grossSales / covers) : 0,
    ordersWithoutCovers,
    compensations,
    discounts: round2(discounts),
    sales,
    taxes: round2(taxes),
    netSales,
    serviceCharges,
    paymentsCash: round2(paymentsCash),
    paymentsCard: round2(paymentsCard),
    paymentsOnline: round2(paymentsOnline),
    refunds: 0,
    losses: 0,
    tips: 0,
    cancellations: 0,
    unpaidStartAmount: 0,
    unpaidStartOrders: 0,
  }
}

export function zaakAnalyticsPctChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null
  return round2(((current - previous) / previous) * 100)
}

function hourBucket(hm: string): number {
  return Number(hm.slice(0, 2)) || 0
}

export function zaakAnalyticsSeriesGross(
  current: Order[],
  previous: Order[],
  interval: ZaakAnalyticsInterval,
  range: ZaakAnalyticsYmdRange,
  compareRange: ZaakAnalyticsYmdRange,
): ZaakAnalyticsChartPoint[] {
  if (interval === 'hour') {
    const cur = new Array(24).fill(0) as number[]
    const prev = new Array(24).fill(0) as number[]
    for (const o of current) {
      const h = hourBucket(getBelgiumTimeHM(new Date(o.created_at || '')))
      cur[h] += Number(o.total) || 0
    }
    for (const o of previous) {
      const h = hourBucket(getBelgiumTimeHM(new Date(o.created_at || '')))
      prev[h] += Number(o.total) || 0
    }
    return cur.map((v, h) => ({
      key: String(h),
      label: String(h),
      current: round2(v),
      previous: round2(prev[h]),
    }))
  }

  if (interval === 'day') {
    const points: ZaakAnalyticsChartPoint[] = []
    let d = range.startYmd
    let p = compareRange.startYmd
    while (d <= range.endYmd && p <= compareRange.endYmd) {
      const sumFor = (list: Order[], ymd: string) =>
        list
          .filter((o) => getBelgiumDateString(new Date(o.created_at || '')) === ymd)
          .reduce((s, o) => s + (Number(o.total) || 0), 0)
      points.push({
        key: d,
        label: String(Number(d.slice(8, 10))),
        current: round2(sumFor(current, d)),
        previous: round2(sumFor(previous, p)),
      })
      if (d === range.endYmd) break
      d = addDaysToBelgiumYMD(d, 1)
      p = addDaysToBelgiumYMD(p, 1)
    }
    return points
  }

  return []
}

export function zaakAnalyticsDowTotals(orders: Order[]): number[] {
  const buckets = new Array(7).fill(0) as number[]
  for (const o of orders) {
    const wd = getBelgiumWeekdayMon0(new Date(o.created_at || ''))
    buckets[wd] += Number(o.total) || 0
  }
  return buckets.map(round2)
}

export function zaakAnalyticsHourTotals(orders: Order[]): number[] {
  const buckets = new Array(24).fill(0) as number[]
  for (const o of orders) {
    const h = hourBucket(getBelgiumTimeHM(new Date(o.created_at || '')))
    buckets[h] += Number(o.total) || 0
  }
  return buckets.map(round2)
}