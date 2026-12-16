import {
  distributeOrderPaymentForZRaport,
  orderCountsTowardRevenueAndZReport,
  type Order,
} from '@/lib/admin-api-order-helpers'
import {
  addDaysToBelgiumYMD,
  getBelgiumTimeHM,
} from '@/lib/belgium-date-bounds'
import {
  zaakAnalyticsFiscalDayForOrder,
  zaakAnalyticsFiscalWeekdayMon0,
  zaakAnalyticsOrderInFiscalRange,
} from '@/lib/zaak-analytics/fiscal-scope'
import type { TenantHourRow } from '@/lib/tenant-business-day'
import type { ZaakAnalyticsInterval, ZaakAnalyticsYmdRange } from '@/lib/zaak-analytics/period'
import {
  zaakAnalyticsMonthBucketLabel,
  zaakAnalyticsWeekBucketLabel,
} from '@/lib/zaak-analytics/chart-format'
import {
  zaakAnalyticsEffectiveChartInterval,
  zaakAnalyticsOrderTypeKey,
  type ZaakAnalyticsChartPoint,
  type ZaakAnalyticsPeriodMetrics,
  type ZaakAnalyticsTopRow,
} from '@/lib/zaak-analytics/metrics'
import type { ZaakAnalyticsServerBundle } from '@/lib/zaak-analytics/server-bundle'

const round2 = (n: number) => Math.round(n * 100) / 100

function isCoverOrder(o: Order): boolean {
  return (
    String(o.order_type || '').toUpperCase() === 'DINE_IN' &&
    o.table_number != null &&
    String(o.table_number).trim() !== ''
  )
}

type MetricsAcc = {
  grossSales: number
  discounts: number
  taxes: number
  paymentsCash: number
  paymentsCard: number
  paymentsOnline: number
  orderCount: number
  covers: number
  ordersWithoutCovers: number
}

function emptyMetricsAcc(): MetricsAcc {
  return {
    grossSales: 0,
    discounts: 0,
    taxes: 0,
    paymentsCash: 0,
    paymentsCard: 0,
    paymentsOnline: 0,
    orderCount: 0,
    covers: 0,
    ordersWithoutCovers: 0,
  }
}

function ingestMetrics(acc: MetricsAcc, o: Order): void {
  acc.grossSales += Number(o.total) || 0
  acc.discounts += Number(o.discount_amount) || 0
  acc.taxes += Number(o.tax) || 0
  const split = distributeOrderPaymentForZRaport(o)
  acc.paymentsCash += split.cash
  acc.paymentsCard += split.card
  acc.paymentsOnline += split.online
  if (isCoverOrder(o)) acc.covers += 1
  else acc.ordersWithoutCovers += 1
  acc.orderCount += 1
}

function finalizeMetrics(acc: MetricsAcc): ZaakAnalyticsPeriodMetrics {
  const { grossSales, orderCount, discounts, taxes } = acc
  const sales = round2(grossSales - discounts)
  const netSales = round2(sales - taxes)
  return {
    grossSales: round2(grossSales),
    orderCount,
    avgOrder: orderCount > 0 ? round2(grossSales / orderCount) : 0,
    covers: acc.covers,
    avgCover: acc.covers > 0 ? round2(grossSales / acc.covers) : 0,
    ordersWithoutCovers: acc.ordersWithoutCovers,
    compensations: 0,
    discounts: round2(discounts),
    sales,
    taxes: round2(taxes),
    netSales,
    serviceCharges: 0,
    paymentsCash: round2(acc.paymentsCash),
    paymentsCard: round2(acc.paymentsCard),
    paymentsOnline: round2(acc.paymentsOnline),
    refunds: 0,
    losses: 0,
    tips: 0,
    cancellations: 0,
    unpaidStartAmount: 0,
    unpaidStartOrders: 0,
  }
}

function weekBucketStart(
  ymd: string,
  rangeStart: string,
  rangeEnd: string,
): string | null {
  if (ymd < rangeStart || ymd > rangeEnd) return null
  let d = rangeStart
  while (d <= rangeEnd) {
    let weekEnd = d
    for (let i = 0; i < 6; i++) {
      const next = addDaysToBelgiumYMD(weekEnd, 1)
      if (next > rangeEnd) break
      weekEnd = next
    }
    if (ymd >= d && ymd <= weekEnd) return d
    if (weekEnd >= rangeEnd) break
    d = addDaysToBelgiumYMD(weekEnd, 1)
  }
  return null
}

function hourBucket(hm: string): number {
  return Number(hm.slice(0, 2)) || 0
}

function buildSeriesFromMaps(
  interval: ZaakAnalyticsInterval,
  range: ZaakAnalyticsYmdRange,
  compareRange: ZaakAnalyticsYmdRange,
  curMap: Map<string, number>,
  prevMap: Map<string, number>,
  curHours: number[],
  prevHours: number[],
): ZaakAnalyticsChartPoint[] {
  const effective = zaakAnalyticsEffectiveChartInterval(interval, range)

  if (effective === 'hour') {
    return curHours.map((v, h) => ({
      key: String(h),
      label: String(h),
      current: round2(v),
      previous: round2(prevHours[h] ?? 0),
    }))
  }

  if (effective === 'week') {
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
        current: round2(curMap.get(d) ?? 0),
        previous: round2(prevMap.get(p) ?? 0),
      })
      if (weekEnd >= range.endYmd) break
      d = addDaysToBelgiumYMD(weekEnd, 1)
      p = addDaysToBelgiumYMD(pEnd, 1)
    }
    return points
  }

  if (effective === 'month') {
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
      return {
        key: ymKey,
        label: zaakAnalyticsMonthBucketLabel(`${ymKey}-01`),
        current: round2(curMap.get(ymKey) ?? 0),
        previous: round2(prevMap.get(cYm) ?? 0),
      }
    })
  }

  const points: ZaakAnalyticsChartPoint[] = []
  let d = range.startYmd
  let p = compareRange.startYmd
  while (d <= range.endYmd && p <= compareRange.endYmd) {
    points.push({
      key: d,
      label: String(Number(d.slice(8, 10))),
      current: round2(curMap.get(d) ?? 0),
      previous: round2(prevMap.get(p) ?? 0),
    })
    if (d === range.endYmd) break
    d = addDaysToBelgiumYMD(d, 1)
    p = addDaysToBelgiumYMD(p, 1)
  }
  return points
}

export class ZaakAnalyticsStreamAggregator {
  private readonly tenantSlug: string
  private readonly openingHours: TenantHourRow[]
  private readonly range: ZaakAnalyticsYmdRange
  private readonly compareRange: ZaakAnalyticsYmdRange | null
  private readonly interval: ZaakAnalyticsInterval
  private readonly weekdays: number[] | null
  private readonly effectiveInterval: ZaakAnalyticsInterval

  private currentAcc = emptyMetricsAcc()
  private previousAcc = emptyMetricsAcc()
  private readonly dow = new Array(7).fill(0) as number[]
  private readonly hourTotals = new Array(24).fill(0) as number[]
  private readonly orderProfiles = new Map<string, number>()

  private readonly seriesCur = new Map<string, number>()
  private readonly seriesPrev = new Map<string, number>()
  private readonly seriesCurHours = new Array(24).fill(0) as number[]
  private readonly seriesPrevHours = new Array(24).fill(0) as number[]

  constructor(
    tenantSlug: string,
    hours: TenantHourRow[],
    range: ZaakAnalyticsYmdRange,
    compareRange: ZaakAnalyticsYmdRange | null,
    interval: ZaakAnalyticsInterval,
    weekdays: number[] | null,
  ) {
    this.tenantSlug = tenantSlug
    this.openingHours = hours
    this.range = range
    this.compareRange = compareRange
    this.interval = interval
    this.weekdays = weekdays
    this.effectiveInterval = zaakAnalyticsEffectiveChartInterval(interval, range)
  }

  ingest(raw: Record<string, unknown>): void {
    const o = raw as unknown as Order
    if (!orderCountsTowardRevenueAndZReport(o)) return

    const created = String(o.created_at || '')
    const fiscal = zaakAnalyticsFiscalDayForOrder(this.tenantSlug, created, this.openingHours)
    if (!fiscal) return

    const total = Number(o.total) || 0

    const inCurrent = zaakAnalyticsOrderInFiscalRange(
      o,
      this.tenantSlug,
      this.openingHours,
      this.range,
      this.weekdays,
    )
    const inPrevious =
      this.compareRange != null &&
      zaakAnalyticsOrderInFiscalRange(
        o,
        this.tenantSlug,
        this.openingHours,
        this.compareRange,
        this.weekdays,
      )

    if (inCurrent) {
      ingestMetrics(this.currentAcc, o)
      const wd = zaakAnalyticsFiscalWeekdayMon0(fiscal)
      this.dow[wd] += total
      const h = hourBucket(getBelgiumTimeHM(new Date(created)))
      this.hourTotals[h] += total
      const pk = zaakAnalyticsOrderTypeKey(o.order_type)
      this.orderProfiles.set(pk, (this.orderProfiles.get(pk) ?? 0) + total)
      this.addSeriesCurrent(total, fiscal, created)
    }

    if (inPrevious && this.compareRange) {
      ingestMetrics(this.previousAcc, o)
      const fiscalPrev = fiscal
      this.addSeriesPrevious(total, fiscalPrev, created)
    }
  }

  private addSeriesCurrent(total: number, ymd: string, createdAt: string | null | undefined): void {
    if (this.effectiveInterval === 'hour') {
      const h = hourBucket(getBelgiumTimeHM(new Date(createdAt || '')))
      this.seriesCurHours[h] += total
      return
    }
    if (this.effectiveInterval === 'week') {
      const key = weekBucketStart(ymd, this.range.startYmd, this.range.endYmd)
      if (key) this.seriesCur.set(key, (this.seriesCur.get(key) ?? 0) + total)
      return
    }
    if (this.effectiveInterval === 'month') {
      const key = ymd.slice(0, 7)
      this.seriesCur.set(key, (this.seriesCur.get(key) ?? 0) + total)
      return
    }
    this.seriesCur.set(ymd, (this.seriesCur.get(ymd) ?? 0) + total)
  }

  private addSeriesPrevious(total: number, ymd: string, createdAt: string | null | undefined): void {
    const cmp = this.compareRange!
    if (this.effectiveInterval === 'hour') {
      const h = hourBucket(getBelgiumTimeHM(new Date(createdAt || '')))
      this.seriesPrevHours[h] += total
      return
    }
    if (this.effectiveInterval === 'week') {
      const key = weekBucketStart(ymd, cmp.startYmd, cmp.endYmd)
      if (key) this.seriesPrev.set(key, (this.seriesPrev.get(key) ?? 0) + total)
      return
    }
    if (this.effectiveInterval === 'month') {
      const key = ymd.slice(0, 7)
      this.seriesPrev.set(key, (this.seriesPrev.get(key) ?? 0) + total)
      return
    }
    this.seriesPrev.set(ymd, (this.seriesPrev.get(ymd) ?? 0) + total)
  }

  finalize(): ZaakAnalyticsServerBundle {
    const cmpRange = this.compareRange ?? this.range
    const orderProfiles: ZaakAnalyticsTopRow[] = [...this.orderProfiles.entries()]
      .map(([key, amount]) => ({ key, label: key, amount: round2(amount) }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5)

    return {
      metrics: finalizeMetrics(this.currentAcc),
      compareMetrics: this.compareRange ? finalizeMetrics(this.previousAcc) : null,
      series: buildSeriesFromMaps(
        this.interval,
        this.range,
        cmpRange,
        this.seriesCur,
        this.seriesPrev,
        this.seriesCurHours,
        this.seriesPrevHours,
      ),
      dow: this.dow.map(round2),
      hours: this.hourTotals.map(round2),
      orderProfiles,
    }
  }
}