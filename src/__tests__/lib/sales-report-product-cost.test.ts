import {
  parseMenuProductCostPrice,
  salesReportMarginLineTotal,
  salesReportMarginPerUnit,
  salesReportPurchaseLineTotal,
  sumSalesReportPurchaseAndMarginTotals,
} from '@/lib/sales-report/product-cost'

describe('sales-report product cost', () => {
  it('parseert aankoopprijs', () => {
    expect(parseMenuProductCostPrice('')).toBe(null)
    expect(parseMenuProductCostPrice('1,25')).toBe(1.25)
    expect(parseMenuProductCostPrice('2.5')).toBe(2.5)
    expect(parseMenuProductCostPrice('-1')).toBe('invalid')
  })

  it('berekent winst per stuk (verkoop − aankoop)', () => {
    expect(salesReportMarginPerUnit(5, 1.5)).toBe(3.5)
    expect(salesReportMarginPerUnit(null, 1)).toBe(null)
    expect(salesReportMarginPerUnit(4, null)).toBe(null)
  })

  it('berekent regel- en somtotalen aankoop/winst', () => {
    expect(salesReportPurchaseLineTotal(1, 246)).toBe(246)
    expect(salesReportMarginLineTotal(2, 246)).toBe(492)
    expect(salesReportPurchaseLineTotal(null, 10)).toBe(null)
    expect(sumSalesReportPurchaseAndMarginTotals([])).toEqual({
      purchaseTotal: null,
      marginTotal: null,
    })
    expect(
      sumSalesReportPurchaseAndMarginTotals([
        { purchaseUnitPrice: 1, marginPerUnit: 2, quantity: 246 },
        { purchaseUnitPrice: null, marginPerUnit: null, quantity: 5 },
      ]),
    ).toEqual({ purchaseTotal: 246, marginTotal: 492 })
  })
})