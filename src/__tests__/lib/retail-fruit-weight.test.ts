import type { RetailPosSku } from '@/lib/retail-pos-catalog'
import {
  filterRetailDiepvriesSkus,
  filterRetailPackNavSkus,
  filterRetailFruitSkus,
  filterRetailWeightSkus,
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
    kgNav: partial.kgNav ?? null,
  }
}

describe('retail-fruit-weight', () => {
  it('parses weight and price', () => {
    expect(parseRetailWeightKgInput('2,7')).toBe(2.7)
    expect(retailPayableForWeightLine(10, 2.7)).toBe(27)
    expect(retailSkuSoldByWeightKg({ saleUnit: 'kg' })).toBe(true)
    expect(retailSkuSoldByWeightKg({ saleUnit: 'stuk' })).toBe(false)
  })

  it('filterRetailWeightSkus only kg with positive price per nav', () => {
    const list = [
      sku({ productId: 'a', saleUnit: 'kg', price: 2.99, kgNav: 'groente' }),
      sku({ productId: 'b', saleUnit: 'stuk', price: 1 }),
      sku({ productId: 'c', saleUnit: 'kg', price: 0 }),
      sku({ productId: 'd', saleUnit: 'kg', price: 8, kgNav: 'vis' }),
      sku({ productId: 'e', saleUnit: 'kg', price: 3, kgNav: null }),
    ]
    expect(filterRetailFruitSkus(list).map((s) => s.productId).sort()).toEqual(['a', 'e'])
    expect(filterRetailWeightSkus(list, 'vis').map((s) => s.productId)).toEqual(['d'])
  })

  it('filterRetailDiepvriesSkus only stuk with diepvries nav and price', () => {
    const list = [
      sku({ productId: 'a', saleUnit: 'stuk', price: 3.5, kgNav: 'diepvries' }),
      sku({ productId: 'b', saleUnit: 'kg', price: 2, kgNav: 'diepvries' }),
      sku({ productId: 'c', saleUnit: 'stuk', price: 0, kgNav: 'diepvries' }),
      sku({ productId: 'd', saleUnit: 'stuk', price: 4, kgNav: 'groente' }),
    ]
    expect(filterRetailDiepvriesSkus(list).map((s) => s.productId)).toEqual(['a'])
  })

  it('filterRetailPackNavSkus snacks_diepvries', () => {
    const list = [
      sku({ productId: 's1', saleUnit: 'stuk', price: 2.2, kgNav: 'snacks_diepvries' }),
      sku({ productId: 's2', saleUnit: 'stuk', price: 2.2, kgNav: 'diepvries' }),
    ]
    expect(filterRetailPackNavSkus(list, 'snacks_diepvries').map((s) => s.productId)).toEqual([
      's1',
    ])
  })

  it('weighted lines get unique cart keys', () => {
    const base = sku({ productId: 'a', saleUnit: 'kg' })
    const k1 = retailWeightedCartLineKey(base, 1_000)
    const k2 = retailWeightedCartLineKey(base, 1_001)
    expect(k1).not.toBe(k2)
  })
})
