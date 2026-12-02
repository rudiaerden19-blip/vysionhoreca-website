import type { RetailCartLine } from '@/lib/retail-pos-catalog'
import type { RetailSalePrice } from '@/lib/retail-sale-pricing'
import type { KassaCustomerDisplayLine } from '@/lib/kassa-customer-display'

export function buildRetailCustomerDisplayLines(
  cart: RetailCartLine[],
  priced: RetailSalePrice,
): KassaCustomerDisplayLine[] {
  const payableByKey = new Map(priced.lines.map((l) => [l.key, l.payable]))
  return cart.map((line) => {
    const lineTotal =
      Math.round(
        (payableByKey.get(line.sku.lineKey) ?? line.sku.price * line.quantity) * 100,
      ) / 100
    const variantBits = [line.sku.size_label, line.sku.color_label].filter(Boolean).join(' · ')
    const label = variantBits ? `${line.sku.name} (${variantBits})` : line.sku.name
    return {
      label,
      qty: line.quantity,
      lineTotal,
    }
  })
}