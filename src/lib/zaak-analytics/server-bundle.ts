import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchTenantFiscalOpeningHours } from '@/lib/lagoon-fiscal-day'
import { streamOmzetOverviewOrdersServer } from '@/lib/omzet-overview-server-fetch'
import type { ZaakAnalyticsInterval, ZaakAnalyticsYmdRange } from '@/lib/zaak-analytics/period'
import { zaakAnalyticsRangeToUtc } from '@/lib/zaak-analytics/period'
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

  const agg = new ZaakAnalyticsStreamAggregator(
    tenantSlug,
    hours,
    range,
    compareRange,
    interval,
    weekdays,
  )
  const ingestChunk = (chunk: Record<string, unknown>[]) => {
    for (const raw of chunk) agg.ingest(raw)
  }
  const streamOpts = { concurrentPages: 8 as const }
  // Geen UTC-union bij vergelijking: YoY laat een jaar tussen beide periodes — union zou alle bonnen ertussen meenemen.
  if (compareUtc) {
    await Promise.all([
      streamOmzetOverviewOrdersServer(
        client,
        tenantSlug,
        primaryUtc.startUTC,
        primaryUtc.endUTC,
        ingestChunk,
        streamOpts,
      ),
      streamOmzetOverviewOrdersServer(
        client,
        tenantSlug,
        compareUtc.startUTC,
        compareUtc.endUTC,
        ingestChunk,
        streamOpts,
      ),
    ])
  } else {
    await streamOmzetOverviewOrdersServer(
      client,
      tenantSlug,
      primaryUtc.startUTC,
      primaryUtc.endUTC,
      ingestChunk,
      streamOpts,
    )
  }
  return agg.finalize()
}

/** Altijd server-bundle: geen volledige bonnenlijst naar de browser. */
export function zaakAnalyticsPreferServerAggregate(): boolean {
  return true
}