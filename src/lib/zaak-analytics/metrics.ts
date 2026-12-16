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
import {
  zaakAnalyticsMonthBucketLabel,
  zaakAnalyticsWeekBucketLabel,
} from '@/lib/zaak-analytics/chart-format'
import {
  zaakAnalyticsDaysInclusive,
  zaakAnalyticsOrderInYmdRange,
} from '@/lib/zaak-analytics/period'
import {
  zaakAnalyticsFiscalDayForOrder,
  zaakAnalyticsFiscalWeekdayMon0,
  zaakAnalyticsOrderInFiscalRange,
} from '@/lib/zaak-analytics/fiscal-scope'
import type { TenantHourRow } from '@/lib/tenant-business-day'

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
  fiscal?: { tenantSlug: string; hours: TenantHourRow[] },
): Order[] {
  if (fiscal) {
    return orders.filter((o) =>
      zaakAnalyticsOrderInFiscalRange(o, fiscal.tenantSlug, fiscal.hours, range, weekdays),
    )
  }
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

type FiscalCtx = { tenantSlug: string; hours: TenantHourRow[] }

function orderFiscalYmd(
  o: Order,
  fiscal?: FiscalCtx,
): string | null {
  if (fiscal) {
    return zaakAnalyticsFiscalDayForOrder(
      fiscal.tenantSlug,
      String(o.created_at || ''),
      fiscal.hours,
    )
  }
  return getBelgiumDateString(new Date(o.created_at || ''))
}

function sumOrdersBetween(
  list: Order[],
  startYmd: string,
  endYmd: string,
  fiscal?: FiscalCtx,
): number {
  let total = 0
  for (const o of list) {
    const ymd = orderFiscalYmd(o, fiscal)
    if (!ymd || ymd < startYmd || ymd > endYmd) continue
    total += Number(o.total) || 0
  }
  return round2(total)
}

function seriesByWeek(
  current: Order[],
  previous: Order[],
  range: ZaakAnalyticsYmdRange,
  compareRange: ZaakAnalyticsYmdRange,
  fiscal?: FiscalCtx,
): ZaakAnalyticsChartPoint[] {
  const points: ZaakAnalyticsChartPoint[] = []
  let d = range.startYmd
  let p = compareRange.startYmd
  while (d <= range.endYmd) {
    let weekEnd = d
    for (let i = 0; i < 6; i++) {
      const next = addDaysToBelgiumYMD(weekEnd, 1)
      if (next > range.endYmd) break
      weekEnd = next
    }
    let pEnd = p
    for (let i = 0; i < 6; i++) {
      const next = addDaysToBelgiumYMD(pEnd, 1)
      if (next > compareRange.endYmd) break
      pEnd = next
    }
    points.push({
      key: d,
      label: zaakAnalyticsWeekBucketLabel(d, weekEnd),
      current: sumOrdersBetween(current, d, weekEnd, fiscal),
      previous: sumOrdersBetween(previous, p, pEnd, fiscal),
    })
    if (weekEnd >= range.endYmd) break
    d = addDaysToBelgiumYMD(weekEnd, 1)
    p = addDaysToBelgiumYMD(pEnd, 1)
  }
  return points
}

function seriesByMonth(
  current: Order[],
  previous: Order[],
  range: ZaakAnalyticsYmdRange,
  compareRange: ZaakAnalyticsYmdRange,
  fiscal?: FiscalCtx,
): ZaakAnalyticsChartPoint[] {
  const months: string[] = []
  let ym = range.startYmd.slice(0, 7)
  const endYm = range.endYmd.slice(0, 7)
  while (ym <= endYm) {
    months.push(ym)
    const [y, m] = ym.split('-').map(Number)
    const nextM = m === 12 ? 1 : m + 1
    const nextY = m === 12 ? y + 1 : y
    ym = `${nextY}-${String(nextM).padStart(2, '0')}`
  }
  const compareMonths: string[] = []
  let cym = compareRange.startYmd.slice(0, 7)
  const cEndYm = compareRange.endYmd.slice(0, 7)
  while (cym <= cEndYm) {
    compareMonths.push(cym)
    const [y, m] = cym.split('-').map(Number)
    const nextM = m === 12 ? 1 : m + 1
    const nextY = m === 12 ? y + 1 : y
    cym = `${nextY}-${String(nextM).padStart(2, '0')}`
  }
  return months.map((ymKey, idx) => {
    const cYm = compareMonths[idx] ?? compareMonths[compareMonths.length - 1] ?? ymKey
    const sumMonth = (list: Order[], prefix: string, r: ZaakAnalyticsYmdRange) => {
      let t = 0
      for (const o of list) {
        const ymd = orderFiscalYmd(o, fiscal)
        if (!ymd || !ymd.startsWith(prefix)) continue
        if (ymd < r.startYmd || ymd > r.endYmd) continue
        t += Number(o.total) || 0
      }
      return round2(t)
    }
    return {
      key: ymKey,
      label: zaakAnalyticsMonthBucketLabel(`${ymKey}-01`),
      current: sumMonth(current, ymKey, range),
      previous: sumMonth(previous, cYm, compareRange),
    }
  })
}

export function zaakAnalyticsEffectiveChartInterval(
  interval: ZaakAnalyticsInterval,
  range: ZaakAnalyticsYmdRange,
): ZaakAnalyticsInterval {
  if (interval === 'hour' || interval === 'week' || interval === 'month') return interval
  const days = zaakAnalyticsDaysInclusive(range)
  if (days > 35) return 'week'
  if (days > 120) return 'month'
  return 'day'
}

export function zaakAnalyticsSeriesGross(
  current: Order[],
  previous: Order[],
  interval: ZaakAnalyticsInterval,
  range: ZaakAnalyticsYmdRange,
  compareRange: ZaakAnalyticsYmdRange,
  fiscal?: FiscalCtx,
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

  const effective = zaakAnalyticsEffectiveChartInterval(interval, range)

  if (effective === 'week') {
    return seriesByWeek(current, previous, range, compareRange, fiscal)
  }
  if (effective === 'month') {
    return seriesByMonth(current, previous, range, compareRange, fiscal)
  }

  if (effective === 'day') {
    const points: ZaakAnalyticsChartPoint[] = []
    let d = range.startYmd
    let p = compareRange.startYmd
    while (d <= range.endYmd && p <= compareRange.endYmd) {
      points.push({
        key: d,
        label: String(Number(d.slice(8, 10))),
        current: sumOrdersBetween(current, d, d, fiscal),
        previous: sumOrdersBetween(previous, p, p, fiscal),
      })
      if (d === range.endYmd) break
      d = addDaysToBelgiumYMD(d, 1)
      p = addDaysToBelgiumYMD(p, 1)
    }
    return points
  }

  return []
}

export function zaakAnalyticsDowTotals(orders: Order[], fiscal?: FiscalCtx): number[] {
  const buckets = new Array(7).fill(0) as number[]
  for (const o of orders) {
    const ymd = orderFiscalYmd(o, fiscal)
    if (!ymd) continue
    const wd = fiscal
      ? zaakAnalyticsFiscalWeekdayMon0(ymd)
      : getBelgiumWeekdayMon0(new Date(o.created_at || ''))
    buckets[wd] += Number(o.total) || 0
  }
  return buckets.map(round2)
}

export type ZaakAnalyticsTopRow = { key: string; label: string; amount: number }

const ORDER_PROFILE_KEYS: Record<string, string> = {
  DINE_IN: 'dineIn',
  TAKEAWAY: 'takeaway',
  DELIVERY: 'delivery',
  pickup: 'pickup',
  delivery: 'deliveryWeb',
  group: 'group',
}

export function zaakAnalyticsOrderTypeKey(orderType: string | null | undefined): string {
  const raw = String(orderType ?? '').trim()
  if (ORDER_PROFILE_KEYS[raw]) return ORDER_PROFILE_KEYS[raw]
  const lower = raw.toLowerCase()
  if (ORDER_PROFILE_KEYS[lower]) return ORDER_PROFILE_KEYS[lower]
  return raw ? `custom:${lower}` : 'other'
}

export function zaakAnalyticsTopOrderProfiles(orders: Order[]): ZaakAnalyticsTopRow[] {
  const map = new Map<string, number>()
  for (const o of orders) {
    if (!orderCountsTowardRevenueAndZReport(o)) continue
    const key = zaakAnalyticsOrderTypeKey(o.order_type)
    map.set(key, (map.get(key) ?? 0) + (Number(o.total) || 0))
  }
  return [...map.entries()]
    .map(([key, amount]) => ({ key, label: key, amount: round2(amount) }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5)
}

export function zaakAnalyticsTopFromSalesRows(
  rows: { label: string; grossIncl: number; key?: string }[],
): ZaakAnalyticsTopRow[] {
  return rows
    .filter((r) => (Number(r.grossIncl) || 0) > 0)
    .map((r) => ({
      key: r.key ?? r.label,
      label: r.label,
      amount: round2(Number(r.grossIncl) || 0),
    }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5)
}

export function zaakAnalyticsHourTotals(orders: Order[]): number[] {
  const buckets = new Array(24).fill(0) as number[]
  for (const o of orders) {
    const h = hourBucket(getBelgiumTimeHM(new Date(o.created_at || '')))
    buckets[h] += Number(o.total) || 0
  }
  return buckets.map(round2)
}