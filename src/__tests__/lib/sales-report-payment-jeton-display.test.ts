import { normalizeKassaJetonDenominations } from '@/lib/kassa-jeton-math'
import { enrichSalesReportPaymentSummaryJeton } from '@/lib/sales-report/payment-jeton-display'

const DENOMS = normalizeKassaJetonDenominations(300, 50)

describe('sales-report payment jeton display', () => {
  it('verbergt lege jeton-regel; stuks niet uit euro-totaal overschrijven', () => {
    const out = enrichSalesReportPaymentSummaryJeton(
      {
        lines: [
          { key: 'cash', label: 'Contant', amountIncl: 10, orderCount: 1 },
          { key: 'jeton', label: 'Jeton', amountIncl: 0, orderCount: 0 },
          {
            key: 'jeton',
            label: 'Jeton',
            amountIncl: 50,
            orderCount: 2,
            jetonPieces: 16,
          },
        ],
        totalIncl: 60,
        orderCount: 3,
      },
      DENOMS,
    )
    expect(out.lines.map((l) => l.key)).toEqual(['cash', 'jeton'])
    expect(out.lines.find((l) => l.key === 'jeton')?.jetonPieces).toBe(20)
  })
})