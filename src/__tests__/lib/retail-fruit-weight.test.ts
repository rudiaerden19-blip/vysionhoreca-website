import {
  clampRetailWeightKg,
  filterRetailFruitSkus,
  parseRetailWeightKgInput,
  retailPayableForWeightLine,
  retailSkuSoldByWeightKg,
  retailWeightedCartLineKey,
} from '@/lib/retail-fruit-weight'
import type { RetailPosSku } from '@/lib/retail-pos-catalog'

describe('retail-fruit-weight', () => {
  it('parses comma decimals and clamps to 3 decimals', () => {
    expect(parseRetailWeightKgInput('2,7')).toBe(2.7)
    expect(parseRetailWeightKgInput('2,7001')).toBe(2.7)
    expect(clampRetailWeightKg(1.23456)).toBe(1.235)
  })

  it('computes payable per kg', () => {
    expect(retailPayableForWeightLine(10, 2.7)).toBe(27)
    expect(retailPayableForWeightLine(3.33, 0.5)).toBe(1.67)
  })

  it('unique weighted line keys', () => {
    const base = { productId: 'p1', variantId: null as string | null }
    expect(retailWeightedCartLineKey(base, 100)).toBe('w:p1:base:100')
    expect(retailWeightedCartLineKey(base, 101)).not.toBe(retailWeightedCartLineKey(base, 100))
  })

  it('filters fruit skus', () => {
    const skus = [
      { lineKey: 'a', productId: '1', name: 'Banaan', price: 2, saleUnit: 'kg' },
      { lineKey: 'b', productId: '2', name: 'Brood', price: 3, saleUnit: 'stuk' },
      { lineKey: 'c', productId: '3', name: 'Appel', price: 0, saleUnit: 'kg' },
    ] as RetailPosSku[]
    const fruit = filterRetailFruitSkus(skus)
    expect(fruit.map((s) => s.name)).toEqual(['Banaan'])
    expect(retailSkuSoldByWeightKg(fruit[0])).toBe(true)
  })
})