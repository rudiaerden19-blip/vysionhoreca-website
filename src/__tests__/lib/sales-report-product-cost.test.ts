import {
  parseMenuProductCostPrice,
  salesReportMarginPerUnit,
} from '@/lib/sales-report/product-cost'

describe('sales-report product cost', () => {
  it('parseert aankoopprijs', () => {
    expect(parseMenuProductCostPrice('')).toBe(null)
    expect(parseMenuProductCostPrice('1,25')).toBe(1.25)
    expect(parseMenuProductCostPrice('2.5')).toBe(2.5)
    expect(parseMenuProductCostPrice('-1')).toBe('invalid')
  })

  it('berekent marge per stuk', () => {
    expect(salesReportMarginPerUnit(5, 1.5)).toBe(3.5)
    expect(salesReportMarginPerUnit(null, 1)).toBe(null)
    expect(salesReportMarginPerUnit(4, null)).toBe(null)
  })
})