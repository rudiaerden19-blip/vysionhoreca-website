import { retailCheckoutCartSignature } from '@/lib/retail-kassa-pos'
import type { RetailCartLine, RetailPosSku } from '@/lib/retail-pos-catalog'

function line(productId: string, qty: number): RetailCartLine {
  const sku = {
    lineKey: `p:${productId}`,
    productId,
    variantId: null,
    name: 'Item',
    description: '',
    price: 1,
    image_url: '',
    article_number: null,
    barcode: null,
    size_label: null,
    color_label: null,
    track_stock: false,
    stock_quantity: 0,
    low_stock_threshold: 5,
    category_id: null,
  } satisfies RetailPosSku
  return { sku, quantity: qty }
}

describe('retail checkout idempotency', () => {
  it('retailCheckoutCartSignature is stable for same cart', () => {
    const a = [line('1', 2), line('2', 1)]
    const b = [line('1', 2), line('2', 1)]
    expect(retailCheckoutCartSignature(a)).toBe(retailCheckoutCartSignature(b))
  })

  it('retailCheckoutCartSignature changes when qty changes', () => {
    expect(retailCheckoutCartSignature([line('1', 2)])).not.toBe(
      retailCheckoutCartSignature([line('1', 3)]),
    )
  })
})