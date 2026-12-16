import { applyStoredCostsToSalesReportPayload } from '@/lib/sales-report/product-cost-store'
import type { SalesReportPayload } from '@/lib/sales-report/types'

const emptyPayload = (): SalesReportPayload => ({
  rows: [
    {
      key: 'p:abc',
      productId: 'abc',
      periodKey: null,
      label: 'Test',
      pctGrossShare: 0,
      pctOrders: 0,
      pctQuantity: 0,
      salesIncl: 10,
      grossIncl: 10,
      netExcl: 9,
      orderCount: 1,
      quantity: 2,
      catalogUnitPrice: 5,
      avgSaleUnitPrice: 5,
      purchaseUnitPrice: null,
      marginPerUnit: null,
    },
  ],
  totals: {} as SalesReportPayload['totals'],
  vatSubtotals: [],
  paymentSummary: { lines: [], totalIncl: 0, orderCount: 0 },
  meta: { from: '2026-12-01', to: '2026-12-01', orderCount: 1 },
})

describe('sales-report product cost store', () => {
  const tenant = 'test-tenant-store'

  beforeEach(() => {
    localStorage.clear()
  })

  it('past opgeslagen aankoopprijs toe na laden', () => {
    localStorage.setItem(
      `vysion_sales_report_product_cost_${tenant}`,
      JSON.stringify({ abc: 1.5 }),
    )
    const merged = applyStoredCostsToSalesReportPayload(tenant, emptyPayload())
    expect(merged.rows[0].purchaseUnitPrice).toBe(1.5)
    expect(merged.rows[0].marginPerUnit).toBe(3.5)
  })
})