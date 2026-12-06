import {
  normalizeRetailMarginBtw,
  parseRetailMarginCostInput,
  retailMarginFromPrices,
} from '@/lib/retail-product-margin'

describe('retail-product-margin', () => {
  it('normalizeRetailMarginBtw', () => {
    expect(normalizeRetailMarginBtw(6)).toBe(6)
    expect(normalizeRetailMarginBtw(9)).toBe(21)
    expect(normalizeRetailMarginBtw(null, 12)).toBe(12)
  })

  it('retailMarginFromPrices: verkoop − aankoop', () => {
    const { profitIncl, profitExcl } = retailMarginFromPrices(10, 6, 21)
    expect(profitIncl).toBe(4)
    expect(profitExcl).toBeCloseTo(4 / 1.21, 2)
  })

  it('missing cost', () => {
    expect(retailMarginFromPrices(5, null, 21).profitIncl).toBeNull()
  })

  it('parseRetailMarginCostInput', () => {
    expect(parseRetailMarginCostInput('3,50')).toBe(3.5)
    expect(parseRetailMarginCostInput('')).toBeNull()
  })
})