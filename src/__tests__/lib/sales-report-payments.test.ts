import type { Order } from '@/lib/admin-api-order-helpers'
import { buildSalesReportPaymentSummary } from '@/lib/sales-report/payments'

describe('sales-report payments', () => {
  it('groepeert per betaalmethode', () => {
    const orders = [
      {
        order_type: 'DINE_IN',
        status: 'completed',
        payment_status: 'paid',
        payment_method: 'CASH',
        total: 10,
      },
      {
        order_type: 'DINE_IN',
        status: 'completed',
        payment_status: 'paid',
        payment_method: 'BANCONTACT',
        total: 25,
      },
      {
        order_type: 'DINE_IN',
        status: 'completed',
        payment_status: 'paid',
        payment_method: 'SPLIT',
        payment_split_cash: 5,
        payment_split_card: 15,
        total: 20,
      },
    ] as unknown as Order[]
    const summary = buildSalesReportPaymentSummary(orders)
    expect(summary.orderCount).toBe(3)
    expect(summary.totalIncl).toBe(55)
    const cash = summary.lines.find((l) => l.key === 'cash')
    const bancontact = summary.lines.find((l) => l.key === 'bancontact')
    const card = summary.lines.find((l) => l.key === 'card')
    expect(cash?.amountIncl).toBe(15)
    expect(bancontact?.amountIncl).toBe(25)
    expect(card?.amountIncl).toBe(15)
  })
})