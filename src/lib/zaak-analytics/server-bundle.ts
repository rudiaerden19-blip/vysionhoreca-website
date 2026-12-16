import type { SupabaseClient } from '@supabase/supabase-js'
import type { Order } from '@/lib/admin-api-order-helpers'
import { streamOmzetOverviewOrdersServer } from '@/lib/omzet-overview-server-fetch'
import type { ZaakAnalyticsInterval, ZaakAnalyticsYmdRange } from '@/lib/zaak-analytics/period'
import {
  zaakAnalyticsDaysInclusive,
  zaakAnalyticsRangeToUtc,
  zaakAnalyticsUnionUtc,
} from '@/lib/zaak-analytics/period'
import {
  zaakAnalyticsComputeMetrics,
  zaakAnalyticsDowTotals,
  zaakAnalyticsFilterOrders,
  zaakAnalyticsHourTotals,
  zaakAnalyticsSeriesGross,
  zaakAnalyticsTopOrderProfiles,
  type ZaakAnalyticsChartPoint,
  type ZaakAnalyticsPeriodMetrics,
  type ZaakAnalyticsTopRow,
} from '@/lib/zaak-analytics/metrics'

/** Vanaf deze lengte geen volledige bonnenlijst naar de browser. */
export const ZAAK_ANALYTICS_SERVER_AGGREGATE_MIN_DAYS = 36

export type ZaakAnalyticsServerBundle = {
  metrics: ZaakAnalyticsPeriodMetrics
  compareMetrics: ZaakAnalyticsPeriodMetrics | null
  series: ZaakAnalyticsChartPoint[]
  dow: number[]
  hours: number[]
  orderProfiles: ZaakAnalyticsTopRow[]
}

async function collectOrdersStreaming(
  client: SupabaseClient,
  tenantSlug: string,
  startUTC: string,
  endUTC: string,
): Promise<Order[]> {
  const rows: Order[] = []
  await streamOmzetOverviewOrdersServer(client, tenantSlug, startUTC, endUTC, (chunk) => {
    for (const raw of chunk) rows.push(raw as unknown as Order)
  })
  return rows
}

export async function loadZaakAnalyticsServerBundle(
  client: SupabaseClient,
  tenantSlug: string,
  range: ZaakAnalyticsYmdRange,
  compareRange: ZaakAnalyticsYmdRange | null,
  interval: ZaakAnalyticsInterval,
  weekdays: number[] | null,
): Promise<ZaakAnalyticsServerBundle> {
  const primaryUtc = zaakAnalyticsRangeToUtc(range)
  const compareUtc = compareRange ? zaakAnalyticsRangeToUtc(compareRange) : null
  const fetchUtc = compareUtc
    ? zaakAnalyticsUnionUtc(primaryUtc, compareUtc)
    : primaryUtc

  const orders = await collectOrdersStreaming(
    client,
    tenantSlug,
    fetchUtc.startUTC,
    fetchUtc.endUTC,
  )

  const currentOrders = zaakAnalyticsFilterOrders(orders, range, weekdays)
  const previousOrders = compareRange
    ? zaakAnalyticsFilterOrders(orders, compareRange, weekdays)
    : []

  const cmpRange = compareRange ?? range
  return {
    metrics: zaakAnalyticsComputeMetrics(currentOrders),
    compareMetrics: compareRange ? zaakAnalyticsComputeMetrics(previousOrders) : null,
    series: zaakAnalyticsSeriesGross(
      currentOrders,
      previousOrders,
      interval,
      range,
      cmpRange,
    ),
    dow: zaakAnalyticsDowTotals(currentOrders),
    hours: zaakAnalyticsHourTotals(currentOrders),
    orderProfiles: zaakAnalyticsTopOrderProfiles(currentOrders),
  }
}

export function zaakAnalyticsPreferServerAggregate(
  range: ZaakAnalyticsYmdRange,
  compareRange: ZaakAnalyticsYmdRange | null,
): boolean {
  if (zaakAnalyticsDaysInclusive(range) >= ZAAK_ANALYTICS_SERVER_AGGREGATE_MIN_DAYS) return true
  if (compareRange && zaakAnalyticsDaysInclusive(compareRange) >= ZAAK_ANALYTICS_SERVER_AGGREGATE_MIN_DAYS) {
    return true
  }
  return false
}