import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchTenantFiscalOpeningHours } from '@/lib/lagoon-fiscal-day'
import { streamOmzetOverviewOrdersServer } from '@/lib/omzet-overview-server-fetch'
import type { ZaakAnalyticsInterval, ZaakAnalyticsYmdRange } from '@/lib/zaak-analytics/period'
import {
  zaakAnalyticsRangeToUtc,
  zaakAnalyticsUnionUtc,
} from '@/lib/zaak-analytics/period'
import {
  type ZaakAnalyticsChartPoint,
  type ZaakAnalyticsPeriodMetrics,
  type ZaakAnalyticsTopRow,
} from '@/lib/zaak-analytics/metrics'
import { ZaakAnalyticsStreamAggregator } from '@/lib/zaak-analytics/stream-aggregate'

export type ZaakAnalyticsServerBundle = {
  metrics: ZaakAnalyticsPeriodMetrics
  compareMetrics: ZaakAnalyticsPeriodMetrics | null
  series: ZaakAnalyticsChartPoint[]
  dow: number[]
  hours: number[]
  orderProfiles: ZaakAnalyticsTopRow[]
}

export async function loadZaakAnalyticsServerBundle(
  client: SupabaseClient,
  tenantSlug: string,
  range: ZaakAnalyticsYmdRange,
  compareRange: ZaakAnalyticsYmdRange | null,
  interval: ZaakAnalyticsInterval,
  weekdays: number[] | null,
): Promise<ZaakAnalyticsServerBundle> {
  const hours = await fetchTenantFiscalOpeningHours(client, tenantSlug)
  const primaryUtc = zaakAnalyticsRangeToUtc(range, hours)
  const compareUtc = compareRange ? zaakAnalyticsRangeToUtc(compareRange, hours) : null
  const fetchUtc = compareUtc
    ? zaakAnalyticsUnionUtc(primaryUtc, compareUtc)
    : primaryUtc

  const agg = new ZaakAnalyticsStreamAggregator(
    tenantSlug,
    hours,
    range,
    compareRange,
    interval,
    weekdays,
  )
  await streamOmzetOverviewOrdersServer(
    client,
    tenantSlug,
    fetchUtc.startUTC,
    fetchUtc.endUTC,
    (chunk) => {
      for (const raw of chunk) agg.ingest(raw)
    },
    { concurrentPages: 10 },
  )
  return agg.finalize()
}

/** Altijd server-bundle: geen volledige bonnenlijst naar de browser. */
export function zaakAnalyticsPreferServerAggregate(): boolean {
  return true
}