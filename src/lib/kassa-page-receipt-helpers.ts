import type { KassaCartItem as CartItem } from '@/lib/kassa-cart-types'
import type { KassaCustomerDisplayLine } from '@/lib/kassa-customer-display'
import type { KassaLastOrderReceipt } from '@/lib/kassa-cart-types'

export function buildKassaCustomerDisplayLines(cart: CartItem[]): KassaCustomerDisplayLine[] {
  return cart.map((i) => {
    const choicesTotal = (i.choices || []).reduce((s, c) => s + c.price, 0)
    const unit = i.product.price + choicesTotal
    const choiceNames = (i.choices || []).map((c) => c.choiceName).filter(Boolean)
    const choicePart = choiceNames.length > 0 ? `(${choiceNames.join(', ')})`: ''
    const notePart = i.lineNote?.trim() ? ` — ${i.lineNote.trim()}` : ''
    return {
      label: `${i.product.name}${choicePart}${notePart}`,
      qty: i.quantity,
      lineTotal: Math.round(unit * i.quantity * 100) / 100,
    }
  })
}

/** Unieke sleutel per afgeronde verkoop — zonder tijdstip (dat kan per render/build verschillen). */
export function kassaPaidReceiptGuardKey(order: KassaLastOrderReceipt): string {
  const uuid = String(order.kassaClientUuid ?? '').trim()
  if (uuid) return uuid
  const ref = String(order.checkoutReference ?? '').trim()
  const cents = Math.round(order.total * 100)
  return `${order.orderNumber}|${ref}|${cents}`
}

export function kassaPaidReceiptDedupeStorageKey(tenantSlug: string, order: KassaLastOrderReceipt): string {
  return `vysion_kassa_paid_print_ok:${tenantSlug}:${kassaPaidReceiptGuardKey(order)}`
}

export function snapshotCartItemsForAsyncPrint(items: CartItem[]): CartItem[] {
  return items.map((i) => ({
    ...i,
    product: { ...i.product },
    choices: i.choices?.map((c) => ({ ...c })),
  }))
}

/** Gele bon: alleen tegen dubbeltik binnen deze tijd; daarna altijd opnieuw afdrukken mogelijk. */
export const KASSA_DRAFT_RECEIPT_COOLDOWN_MS = 450
