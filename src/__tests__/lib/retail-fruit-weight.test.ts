import {
  parseRetailWeightKgInput,
  retailPayableForWeightLine,
  retailSkuSoldByWeightKg,
} from '@/lib/retail-fruit-weight'

describe('retail-fruit-weight', () => {
  it('parses weight and price', () => {
    expect(parseRetailWeightKgInput('2,7')).toBe(2.7)
    expect(retailPayableForWeightLine(10, 2.7)).toBe(27)
    expect(retailSkuSoldByWeightKg({ saleUnit: 'kg' })).toBe(true)
    expect(retailSkuSoldByWeightKg({ saleUnit: 'stuk' })).toBe(false)
  })
})
