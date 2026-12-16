import { buildSalesReport } from '@/lib/sales-report/aggregate'
import type { Order } from '@/lib/admin-api-order-helpers'

describe('sales-report time grain', () => {
  const products = [{ id: 'p1', name: 'Pils', price: 4, cost_price: 1, category_id: 'c1' }]
  const categories = [{ id: 'c1', name: 'Bieren van vat' }]

  it('splitst stuks per dag en omzetgroep', () => {
    const orders = [
      {
        id: '1',
        order_type: 'DINE_IN',
        status: 'confirmed',
        payment_status: 'paid',
        total: 8,
        created_at: '2026-06-15T20:00:00+02:00',
        items: [{ product_id: 'p1', quantity: 2, total_price: 8, btw_percentage: 21 }],
      },
      {
        id: '2',
        order_type: 'DINE_IN',
        status: 'confirmed',
        payment_status: 'paid',
        total: 4,
        created_at: '2026-06-16T20:00:00+02:00',
        items: [{ product_id: 'p1', quantity: 1, total_price: 4, btw_percentage: 21 }],
      },
    ] as unknown as Order[]

    const payload = buildSalesReport(
      orders,
      products,
      categories,
      'demo',
      [],
      {
        from: '2026-06-15',
        to: '2026-06-16',
        vatFilter: 'all',
        dimension: 'revenue_groups',
        timeGrain: 'day',
      },
      21,
      null,
    )

    expect(payload.rows).toHaveLength(2)
    expect(payload.rows.some((r) => r.quantity === 2 && r.label.includes('Bieren van vat'))).toBe(
      true,
    )
    expect(payload.rows.some((r) => r.quantity === 1)).toBe(true)
  })
})