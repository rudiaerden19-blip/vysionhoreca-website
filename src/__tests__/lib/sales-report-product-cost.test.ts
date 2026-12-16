import {
  parseMenuProductCostPrice,
  salesReportMarginLineTotal,
  salesReportMarginPerUnit,
  salesReportProfitForProductRow,
  salesReportProfitLineTotal,
  salesReportPurchaseLineTotal,
  sumSalesReportProfitTotal,
  sumSalesReportPurchaseAndMarginTotals,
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

  it('berekent regel- en somtotalen aankoop/marge', () => {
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

  it('berekent winst (bruto − aankoop × stuks)', () => {
    expect(salesReportProfitLineTotal(1000, 1.8, 246)).toBe(557.2)
    expect(salesReportProfitLineTotal(100, null, 10)).toBe(null)
    expect(
      sumSalesReportProfitTotal([
        { label: 'Frieten', grossIncl: 1000, purchaseUnitPrice: 1.8, quantity: 246 },
        { label: 'Cola', grossIncl: 50, purchaseUnitPrice: null, quantity: 2 },
      ]),
    ).toBe(557.2)
  })

  it('winst alleen op niet-jeton bon-bruto en stuks', () => {
    expect(
      salesReportProfitForProductRow({
        label: 'Pils',
        grossIncl: 100,
        profitGrossIncl: 40,
        profitQuantity: 8,
        purchaseUnitPrice: 2,
        quantity: 20,
      }),
    ).toBe(24)
    expect(
      salesReportProfitForProductRow({
        label: 'Pils',
        grossIncl: 100,
        profitGrossIncl: 0,
        profitQuantity: 0,
        purchaseUnitPrice: 2,
        quantity: 20,
      }),
    ).toBe(null)
  })

  it('geen winst op jeton-artikelnamen', () => {
    expect(
      salesReportProfitForProductRow({
        label: '5 jetons',
        grossIncl: 100,
        purchaseUnitPrice: 1,
        quantity: 10,
      }),
    ).toBe(null)
    expect(
      sumSalesReportProfitTotal([
        { label: '5 jetons', grossIncl: 100, purchaseUnitPrice: 1, quantity: 10 },
        { label: 'Pils', grossIncl: 50, purchaseUnitPrice: 1, quantity: 5 },
      ]),
    ).toBe(45)
  })
})