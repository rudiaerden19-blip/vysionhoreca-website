import type { TenantSettings } from '@/lib/admin-api'
import type { KassaCartItem, KassaLastOrderReceipt } from '@/lib/kassa-cart-types'
import { normalizeCategoryVatPercent } from '@/lib/order-vat'
import { formatRetailWeightKgDisplay } from '@/lib/retail-fruit-weight'
import type { RetailReceiptI18n } from '@/lib/retail-kassa-receipt'
import { retailItemPromoNote } from '@/lib/retail-promo'
import type { VysionPrintAgentOrderData, VysionPrintAgentItem } from '@/lib/vysion-print-agent-client'

function promoTemplates(labels: RetailReceiptI18n): { thirdFree: string; line: string } {
  return {
    thirdFree: labels.promoThirdFree || 'derde gratis',
    line: labels.promoLine || '{buy}+{free} · {count} gratis',
  }
}

function retailLinePayable(item: KassaCartItem, labels: RetailReceiptI18n): number {
  const choicesTotal = (item.choices || []).reduce((s, c) => s + c.price, 0)
  return retailItemPromoNote(item.product, item.quantity, choicesTotal, promoTemplates(labels)).payable
}

function retailLineAgentItem(item: KassaCartItem, labels: RetailReceiptI18n): VysionPrintAgentItem {
  const choicesTotal = (item.choices || []).reduce((s, c) => s + c.price, 0)
  const charge = retailItemPromoNote(item.product, item.quantity, choicesTotal, promoTemplates(labels))
  const choices = (item.choices || []).map((c) => ({ name: c.choiceName, price: c.price }))
  const base: VysionPrintAgentItem = {
    quantity: item.quantity,
    name: item.product.name,
    price: charge.payable,
    choices,
  }
  if (charge.note) base.notes = charge.note

  if (item.product.retail_sale_unit === 'kg') {
    const weight = `${formatRetailWeightKgDisplay(item.quantity, 'nl')} kg`
    base.quantity = 1
    base.name = `${weight} ${item.product.name}`
  }

  return base
}

function retailReceiptTotals(
  order: KassaLastOrderReceipt,
  fbVatRate: number,
): { taxTotal: number; subtotalExcl: number } {
  const splitOk =
    Array.isArray(order.vatSplit) &&
    order.vatSplit.length > 0 &&
    typeof order.totalTax === 'number' &&
    typeof order.subtotalExclVat === 'number'
  if (splitOk) {
    return {
      taxTotal: Math.round((order.totalTax as number) * 100) / 100,
      subtotalExcl: Math.round((order.subtotalExclVat as number) * 100) / 100,
    }
  }
  const incl = order.total
  const excl = Math.round((incl / (1 + fbVatRate / 100)) * 100) / 100
  const tax = Math.round((incl - excl) * 100) / 100
  return { taxTotal: tax, subtotalExcl: excl }
}

/**
 * Structured bon for the local Print Agent — same path as horeca (`buildRichReceipt`).
 * Retail-only; horeca callers stay on kassa-print-agent-order-data.ts.
 */
export function buildRetailPrintAgentOrderData(
  order: KassaLastOrderReceipt,
  labels: RetailReceiptI18n,
  tenantInfo: TenantSettings | null,
): VysionPrintAgentOrderData {
  const fbVatRate = normalizeCategoryVatPercent(tenantInfo?.btw_percentage ?? 21, 21)
  const { taxTotal, subtotalExcl } = retailReceiptTotals(order, fbVatRate)

  const items = order.items.map((line) => retailLineAgentItem(line, labels))
  const gross = Math.round(order.items.reduce((s, i) => s + retailLinePayable(i, labels), 0) * 100) / 100
  const discountEuro = Math.round((gross - order.total) * 100) / 100
  if (discountEuro > 0.009) {
    items.push({
      quantity: 1,
      name: labels.receiptDiscount,
      price: -discountEuro,
      choices: [],
    })
  }

  const receiptRef =
    order.checkoutReference ?? (order.orderNumber > 0 ? String(order.orderNumber) : order.orderNumber)

  return {
    orderNumber: receiptRef,
    orderType: order.orderType,
    tableNumber: null,
    items,
    subtotal: subtotalExcl,
    tax: taxTotal,
    total: order.total,
    paymentMethod: order.paymentMethod,
    ...(Array.isArray(order.vatSplit) && order.vatSplit.length > 0
      ? {
          vatLines: order.vatSplit.map((row) => ({
            rate: row.rate,
            tax: row.tax,
          })),
        }
      : {}),
  }
}