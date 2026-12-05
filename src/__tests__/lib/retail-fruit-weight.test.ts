import type { RetailPosSku } from '@/lib/retail-pos-catalog'
import {
  filterRetailFruitSkus,
  parseRetailWeightKgInput,
  retailPayableForWeightLine,
  retailSkuSoldByWeightKg,
  retailWeightedCartLineKey,
} from '@/lib/retail-fruit-weight'

function sku(partial: Partial<RetailPosSku> & Pick<RetailPosSku, 'productId'>): RetailPosSku {
  return {
    lineKey: `p:${partial.productId}`,
    productId: partial.productId,
    variantId: null,
    name: partial.name ?? 'Banaan',
    description: '',
    price: partial.price ?? 2.5,
    image_url: '',
    article_number: null,
    barcode: null,
    size_label: null,
    color_label: null,
    track_stock: false,
    stock_quantity: 0,
    low_stock_threshold: 5,
    category_id: null,
    saleUnit: partial.saleUnit ?? 'stuk',
  }
}

describe('retail-fruit-weight', () => {
  it('parses weight and price', () => {
    expect(parseRetailWeightKgInput('2,7')).toBe(2.7)
    expect(retailPayableForWeightLine(10, 2.7)).toBe(27)
    expect(retailSkuSoldByWeightKg({ saleUnit: 'kg' })).toBe(true)
    expect(retailSkuSoldByWeightKg({ saleUnit: 'stuk' })).toBe(false)
  })

  it('filterRetailFruitSkus only kg with positive price', () => {
    const list = [
      sku({ productId: 'a', saleUnit: 'kg', price: 2.99 }),
      sku({ productId: 'b', saleUnit: 'stuk', price: 1 }),
      sku({ productId: 'c', saleUnit: 'kg', price: 0 }),
    ]
    const out = filterRetailFruitSkus(list)
    expect(out.map((s) => s.productId)).toEqual(['a'])
  })

  it('weighted lines get unique cart keys', () => {
    const base = sku({ productId: 'a', saleUnit: 'kg' })
    const k1 = retailWeightedCartLineKey(base, 1_000)
    const k2 = retailWeightedCartLineKey(base, 1_001)
    expect(k1).not.toBe(k2)
  })
})
