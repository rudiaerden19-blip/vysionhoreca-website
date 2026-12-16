import type { Order } from '@/lib/admin-api-order-helpers'
import {
  zaakAnalyticsComputeMetrics,
  zaakAnalyticsDowTotals,
  zaakAnalyticsFilterOrders,
  zaakAnalyticsHourTotals,
  zaakAnalyticsSeriesGross,
  zaakAnalyticsTopOrderProfiles,
} from '@/lib/zaak-analytics/metrics'
import { ZaakAnalyticsStreamAggregator } from '@/lib/zaak-analytics/stream-aggregate'

const range = { startYmd: '2026-03-01', endYmd: '2026-03-03' }
const compareRange = { startYmd: '2025-03-01', endYmd: '2025-03-03' }

function order(partial: Partial<Order> & { created_at: string; total: number }): Order {
  return {
    id: partial.id ?? '1',
    status: 'completed',
    payment_status: 'paid',
    payment_method: 'cash',
    order_type: 'TAKEAWAY',
    ...partial,
  } as Order
}

describe('ZaakAnalyticsStreamAggregator', () => {
  it('matches in-memory aggregate helpers', () => {
    const orders = [
      order({ created_at: '2026-03-01T12:00:00Z', total: 10 }),
      order({ created_at: '2026-03-02T18:30:00Z', total: 20, order_type: 'DINE_IN', table_number: '5' }),
      order({ created_at: '2025-03-01T10:00:00Z', total: 5 }),
    ]

    const agg = new ZaakAnalyticsStreamAggregator('demo-frituur', [], range, compareRange, 'day', null)
    for (const o of orders) {
      agg.ingest(o as unknown as Record<string, unknown>)
    }
    const streamed = agg.finalize()

    const filteredCurrent = zaakAnalyticsFilterOrders(orders, range, null)
    const filteredPrev = zaakAnalyticsFilterOrders(orders, compareRange, null)

    expect(streamed.metrics).toEqual(zaakAnalyticsComputeMetrics(filteredCurrent))
    expect(streamed.compareMetrics).toEqual(zaakAnalyticsComputeMetrics(filteredPrev))
    expect(streamed.dow).toEqual(zaakAnalyticsDowTotals(filteredCurrent))
    expect(streamed.hours).toEqual(zaakAnalyticsHourTotals(filteredCurrent))
    expect(streamed.orderProfiles).toEqual(zaakAnalyticsTopOrderProfiles(filteredCurrent))
    expect(streamed.series).toEqual(
      zaakAnalyticsSeriesGross(filteredCurrent, filteredPrev, 'day', range, compareRange),
    )
  })
})