import { normalizeKassaJetonDenominations } from '@/lib/kassa-jeton-math'
import { enrichSalesReportPaymentSummaryJeton } from '@/lib/sales-report/payment-jeton-display'

const DENOMS = normalizeKassaJetonDenominations(300, 50)

describe('sales-report payment jeton display', () => {
  it('jeton toont stuks en verbergt lege jeton-regel', () => {
    const out = enrichSalesReportPaymentSummaryJeton(
      {
        lines: [
          { key: 'cash', label: 'Contant', amountIncl: 10, orderCount: 1 },
          { key: 'jeton', label: 'Jeton', amountIncl: 0, orderCount: 0 },
          { key: 'jeton', label: 'Jeton', amountIncl: 50, orderCount: 2 },
        ],
        totalIncl: 60,
        orderCount: 3,
      },
      DENOMS,
    )
    expect(out.lines.map((l) => l.key)).toEqual(['cash', 'jeton'])
    const jeton = out.lines.find((l) => l.key === 'jeton')
    expect(jeton?.jetonPieces).toBe(20)
    expect(jeton?.orderCount).toBe(2)
  })
})