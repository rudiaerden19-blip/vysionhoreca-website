import {
  canUseSalesReportProductsSql,
} from '@/lib/sales-report/load-products-sql'
import type { SalesReportQuery } from '@/lib/sales-report/types'

describe('sales-report SQL products path', () => {
  const base: SalesReportQuery = {
    from: '2026-12-01',
    to: '2026-12-16',
    vatFilter: 'all',
    dimension: 'products',
    timeGrain: 'total',
  }

  it('alleen producten / totaal / geen lagoon', () => {
    expect(canUseSalesReportProductsSql('demo-shop', base)).toBe(true)
    expect(canUseSalesReportProductsSql('the-lagoon', base)).toBe(false)
    expect(
      canUseSalesReportProductsSql('demo', { ...base, dimension: 'payments' }),
    ).toBe(false)
  })
})