import { buildSalesReport } from '@/lib/sales-report/aggregate'
import type { Order } from '@/lib/admin-api-order-helpers'

describe('sales-report aggregate', () => {
  it('groepeert omzet per categorie', () => {
    const orders = [
      {
        id: '1',
        order_type: 'DINE_IN',
        status: 'confirmed',
        payment_status: 'paid',
        total: 12,
        created_at: '2026-06-15T20:00:00+02:00',
        items: [
          { product_id: 'p1', name: 'Koffie', quantity: 2, total_price: 12, btw_percentage: 21 },
        ],
      },
    ] as unknown as Order[]
    const payload = buildSalesReport(
      orders,
      [{ id: 'p1', name: 'Koffie', price: 5, cost_price: 1.5, category_id: 'c1' }],
      [{ id: 'c1', name: 'Warme Dranken' }],
      'demo',
      [],
      {
        from: '2026-06-15',
        to: '2026-06-15',
        vatFilter: 'all',
        dimension: 'revenue_groups',
        timeGrain: 'total',
      },
      21,
      null,
    )
    expect(payload.rows).toHaveLength(1)
    expect(payload.rows[0].label).toBe('Warme Dranken')
    expect(payload.rows[0].productId).toBeNull()
    expect(payload.rows[0].quantity).toBe(2)
    expect(payload.totals.grossIncl).toBe(12)
  })
})