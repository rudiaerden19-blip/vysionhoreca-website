import type { Order } from '@/lib/admin-api-order-helpers'
import {
  kassaJetonPiecesFromEuroTotal,
  normalizeKassaJetonDenominations,
} from '@/lib/kassa-jeton-math'
import {
  buildSalesReportPaymentSummary,
  createSalesReportPaymentAccumulator,
  finalizeSalesReportPaymentSummary,
  ingestSalesReportPaymentOrder,
} from '@/lib/sales-report/payments'

const DENOMS = normalizeKassaJetonDenominations(300, 50)

describe('sales-report payments', () => {
  it('groepeert per betaalmethode', () => {
    const orders = [
      {
        order_type: 'DINE_IN',
        status: 'completed',
        payment_status: 'paid',
        payment_method: 'CASH',
        total: 10,
        created_at: '2026-06-15T12:00:00+02:00',
      },
      {
        order_type: 'DINE_IN',
        status: 'completed',
        payment_status: 'paid',
        payment_method: 'BANCONTACT',
        total: 25,
        created_at: '2026-06-15T13:00:00+02:00',
      },
      {
        order_type: 'DINE_IN',
        status: 'completed',
        payment_status: 'paid',
        payment_method: 'SPLIT',
        payment_split_cash: 5,
        payment_split_card: 15,
        total: 20,
        created_at: '2026-06-15T14:00:00+02:00',
      },
    ] as unknown as Order[]
    const summary = buildSalesReportPaymentSummary(orders, 'demo', [], {
      from: '2026-06-15',
      to: '2026-06-15',
    })
    expect(summary.orderCount).toBe(3)
    expect(summary.totalIncl).toBe(55)
    const cash = summary.lines.find((l) => l.key === 'cash')
    const bancontact = summary.lines.find((l) => l.key === 'bancontact')
    const card = summary.lines.find((l) => l.key === 'card')
    expect(cash?.amountIncl).toBe(15)
    expect(bancontact?.amountIncl).toBe(25)
    expect(card?.amountIncl).toBe(15)
  })

  it('jeton-stuks per bon, niet uit euro-som in één keer', () => {
    const acc = createSalesReportPaymentAccumulator(DENOMS)
    const orders = [
      { payment_method: 'jeton', total: 3 },
      { payment_method: 'jeton', total: 3.5 },
    ] as unknown as Order[]
    for (const o of orders) ingestSalesReportPaymentOrder(acc, o)
    const summary = finalizeSalesReportPaymentSummary(acc)
    const jeton = summary.lines.find((l) => l.key === 'jeton')
    const perOrder =
      kassaJetonPiecesFromEuroTotal(3, DENOMS) +
      kassaJetonPiecesFromEuroTotal(3.5, DENOMS)
    expect(jeton?.jetonPieces).toBe(perOrder)
    expect(jeton?.jetonPieces).toBeGreaterThan(0)
    expect(jeton?.amountIncl).toBe(6.5)
  })
})