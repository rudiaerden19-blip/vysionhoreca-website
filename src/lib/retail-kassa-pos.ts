import { adminDb } from '@/lib/admin-db-client'
import { isDuplicateKassaClientViolation } from '@/lib/kassa-supabase-guards'
import {
  fetchRetailPosSkus,
  peekRetailPosSkusFromCache,
  findRetailSkuByCode,
  lookupRetailSkuByBarcodeFresh,
  invalidateRetailPosSkuCache,
  parseRetailScanPayload,
  resolveRetailSkuForGoodsReceipt,
  resolveRetailSkuLookup,
  searchRetailSkus,
  filterRetailSkusForLiveSearch,
  retailSkuInStock,
  type RetailCartLine,
  type RetailPosSku,
  type RetailScanPayload,
} from '@/lib/retail-pos-catalog'
import { authFetch } from '@/lib/auth-headers'
import { syncZReportAfterOrderSafe } from '@/lib/kassa-z-sync-safe'
import { allocateRetailPromoCharges } from '@/lib/retail-promo'
import { priceRetailSale, type RetailDiscount, type RetailSalePrice } from '@/lib/retail-sale-pricing'
import { normalizeCategoryVatPercent } from '@/lib/order-vat'
import type { KassaPaymentMethod } from '@/lib/kassa-cart-types'
import type { RetailImportRow } from '@/lib/retail-product-import'

export type { RetailCartLine, RetailPosSku, RetailScanPayload }
export {
  fetchRetailPosSkus,
  peekRetailPosSkusFromCache,
  findRetailSkuByCode,
  lookupRetailSkuByBarcodeFresh,
  invalidateRetailPosSkuCache,
  parseRetailScanPayload,
  resolveRetailSkuForGoodsReceipt,
  resolveRetailSkuLookup,
  searchRetailSkus,
  filterRetailSkusForLiveSearch,
  retailSkuInStock,
} from '@/lib/retail-pos-catalog'

/** @deprecated gebruik RetailPosSku */
export type RetailPosProduct = RetailPosSku

export async function fetchRetailPosProducts(tenantSlug: string): Promise<RetailPosSku[]> {
  return fetchRetailPosSkus(tenantSlug)
}

export function findRetailProductByBarcode(skus: RetailPosSku[], code: string): RetailPosSku | null {
  return resolveRetailSkuLookup(skus, code)
}

export function retailLineInStock(sku: RetailPosSku, addQty: number): boolean {
  return retailSkuInStock(sku, addQty)
}

/** Stabiele sleutel per mand-snapshot — zelfde uuid bij retry na netwerkfout. */
export function retailCheckoutCartSignature(lines: RetailCartLine[]): string {
  return lines
    .map((l) => `${l.sku.lineKey}:${l.quantity}`)
    .join('\n')
}

type RetailCheckoutOrderRow = {
  id: string
  order_number: number
  total: number
  retail_store_credit_applied?: number | null
}

async function fetchRetailOrderByKassaClientUuid(
  tenantSlug: string,
  kassaClientUuid: string,
): Promise<RetailCheckoutOrderRow | null> {
  const res = await adminDb.select<RetailCheckoutOrderRow>('orders', {
    tenantSlug,
    match: { tenant_slug: tenantSlug, kassa_client_uuid: kassaClientUuid },
    select: 'id, order_number, total, retail_store_credit_applied',
    single: 'maybe',
  })
  if (!res.ok || !res.data) return null
  const row = res.data
  if (!row?.id || row.order_number == null) return null
  return {
    id: String(row.id),
    order_number: Number(row.order_number),
    total: Number(row.total),
    retail_store_credit_applied: row.retail_store_credit_applied,
  }
}

async function voidRetailCheckoutOrder(tenantSlug: string, orderId: string): Promise<void> {
  await adminDb.delete('orders', { id: orderId, tenant_slug: tenantSlug }, { tenantSlug })
}

async function applyRetailCheckoutRedemptions(
  tenantSlug: string,
  input: {
    orderId: string
    orderNumber: number
    storeApplied: number
    giftApplied: number
    storeCreditId?: string | null
    giftCardId?: string | null
    creditAlreadyOnOrder: number
    createdAtIso: string
  },
): Promise<{ ok: boolean; error?: string }> {
  const { orderId, orderNumber, storeApplied, giftApplied, storeCreditId, giftCardId, creditAlreadyOnOrder } =
    input

  if (storeApplied > 0 && storeCreditId) {
    if (creditAlreadyOnOrder + 0.001 < storeApplied) {
      const redeemRes = await authFetch('/api/retail/store-credit/redeem', {
        method: 'POST',
        body: JSON.stringify({
          tenantSlug,
          creditId: storeCreditId,
          amount: storeApplied,
          orderId,
          orderNumber,
        }),
      })
      const redeemJson = (await redeemRes.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!redeemRes.ok || !redeemJson.ok) {
        if (creditAlreadyOnOrder < 0.001) {
          await voidRetailCheckoutOrder(tenantSlug, orderId)
        }
        return { ok: false, error: redeemJson.error || 'store_credit_redeem_failed' }
      }
    }
  }

  if (giftApplied > 0 && giftCardId) {
    const giftRes = await authFetch('/api/retail/backoffice', {
      method: 'POST',
      body: JSON.stringify({
        op: 'gift.redeem',
        tenantSlug,
        giftCardId,
        amount: giftApplied,
      }),
    })
    const giftJson = (await giftRes.json().catch(() => ({}))) as { ok?: boolean; error?: string }
    const giftErr = giftJson.error || ''
    const giftInsufficientRetry =
      !giftRes.ok &&
      !giftJson.ok &&
      giftErr === 'insufficient' &&
      storeApplied > 0 &&
      creditAlreadyOnOrder + 0.001 >= storeApplied
    if (!giftRes.ok && !giftJson.ok && !giftInsufficientRetry) {
      if (creditAlreadyOnOrder < 0.001 && storeApplied < 0.001) {
        await voidRetailCheckoutOrder(tenantSlug, orderId)
      }
      return { ok: false, error: giftJson.error || 'gift_card_redeem_failed' }
    }
  }

  syncZReportAfterOrderSafe(tenantSlug, input.createdAtIso)
  return { ok: true }
}

const VARIANT_SELECT =
  'id, product_id, article_number, barcode, size_label, color_label, price_override, track_stock, stock_quantity, low_stock_threshold, is_active, sort_order'

const PRODUCT_STOCK_SELECT =
  'id, name, description, price, image_url, category_id, article_number, barcode, size_label, color_label, track_stock, stock_quantity, low_stock_threshold'

async function updateSkuStock(
  tenantSlug: string,
  sku: RetailPosSku,
  nextQty: number,
  extra?: { size_label?: string; color_label?: string },
  opts?: { skipCatalogRefresh?: boolean },
): Promise<{ ok: boolean; sku?: RetailPosSku; error?: string }> {
  if (sku.variantId) {
    const patch: Record<string, unknown> = {
      track_stock: true,
      stock_quantity: nextQty,
    }
    if (extra?.size_label?.trim()) patch.size_label = extra.size_label.trim()
    if (extra?.color_label?.trim()) patch.color_label = extra.color_label.trim()

    const r = await adminDb.update(
      'menu_product_variants',
      patch,
      { id: sku.variantId, tenant_slug: tenantSlug },
      { tenantSlug, select: VARIANT_SELECT },
    )
    if (!r.ok) return { ok: false, error: r.error || 'update_failed'}
    const row = (Array.isArray(r.data) ? r.data[0] : r.data) as Record<string, unknown> | undefined
    if (!row) return { ok: false, error: 'empty_row'}

    if (opts?.skipCatalogRefresh) {
      return { ok: true, sku: { ...sku, stock_quantity: nextQty, track_stock: true } }
    }
    const refreshed = await fetchRetailPosSkus(tenantSlug, { fresh: true })
    const updated = refreshed.find((s) => s.lineKey === sku.lineKey)
    return updated ? { ok: true, sku: updated } : { ok: true, sku }
  }

  const patch: Record<string, unknown> = {
    track_stock: true,
    stock_quantity: nextQty,
  }
  if (extra?.size_label?.trim()) patch.size_label = extra.size_label.trim()
  if (extra?.color_label?.trim()) patch.color_label = extra.color_label.trim()

  const r = await adminDb.update(
    'menu_products',
    patch,
    { id: sku.productId, tenant_slug: tenantSlug },
    { tenantSlug, select: PRODUCT_STOCK_SELECT },
  )
  if (!r.ok) return { ok: false, error: r.error || 'update_failed'}
  if (opts?.skipCatalogRefresh) {
    return { ok: true, sku: { ...sku, stock_quantity: nextQty, track_stock: true } }
  }
  const refreshed = await fetchRetailPosSkus(tenantSlug, { fresh: true })
  const updated = refreshed.find((s) => s.lineKey === sku.lineKey)
  return updated ? { ok: true, sku: updated } : { ok: true, sku }
}

export function priceRetailCart(
  lines: RetailCartLine[],
  options?: {
    loyaltyDiscountEuro?: number
    storeCreditEuro?: number
    giftCardEuro?: number
    customerPercent?: number
    ticketDiscount?: RetailDiscount | null
    tenantVatRate?: number
  },
): RetailSalePrice {
  const promoCharges = allocateRetailPromoCharges(
    lines.map((l) => ({
      key: l.sku.lineKey,
      productId: l.sku.productId,
      unitPrice: l.sku.price,
      quantity: l.quantity,
      soldByWeightKg: l.sku.saleUnit === 'kg',
      promoBuy: l.sku.promoBuy,
      promoFree: l.sku.promoFree,
      promoFrom: l.sku.promoFrom,
      promoUntil: l.sku.promoUntil,
      promoPartnerId: l.sku.promoPartnerId,
    })),
  )
  const fallbackRate = normalizeCategoryVatPercent(options?.tenantVatRate ?? 21, 21)
  return priceRetailSale(
    lines.map((l) => ({
      key: l.sku.lineKey,
      payableAfterPromo: promoCharges.get(l.sku.lineKey)?.payable ?? 0,
      vatRate: normalizeCategoryVatPercent(l.sku.vatRate ?? fallbackRate, fallbackRate),
      lineDiscount: l.lineDiscount,
    })),
    {
      customerPercent: options?.customerPercent,
      ticketDiscount: options?.ticketDiscount,
      loyaltyEuro: options?.loyaltyDiscountEuro,
      creditEuro: (options?.storeCreditEuro ?? 0) + (options?.giftCardEuro ?? 0),
    },
  )
}

export async function completeRetailSale(
  tenantSlug: string,
  lines: RetailCartLine[],
  method: KassaPaymentMethod,
  splitAmounts?: { cash: number; card: number },
  options?: {
    loyaltyMemberId?: string | null
    loyaltyDiscountEuro?: number
    loyaltyRedeemPoints?: number
    kassaStaffId?: string | null
    storeCreditId?: string | null
    storeCreditEuro?: number
    giftCardId?: string | null
    giftCardEuro?: number
    customerPercent?: number
    ticketDiscount?: RetailDiscount | null
    tenantVatRate?: number
    invoiceNumber?: string | null
    /** Zelfde uuid bij retry (idempotent tegen dubbele bon). */
    kassaClientUuid?: string | null
  },
): Promise<{ ok: boolean; orderNumber?: number; orderId?: string; error?: string; priced?: RetailSalePrice }> {
  if (lines.length === 0) return { ok: false, error: 'empty_cart'}

  const beforeCredit = priceRetailCart(lines, {
    ...options,
    storeCreditEuro: 0,
    giftCardEuro: 0,
  })
  const storeApplied =
    Math.round(Math.min(Math.max(0, options?.storeCreditEuro ?? 0), beforeCredit.total) * 100) / 100
  const giftApplied =
    Math.round(
      Math.min(Math.max(0, options?.giftCardEuro ?? 0), Math.max(0, beforeCredit.total - storeApplied)) * 100,
    ) / 100
  const priced = priceRetailCart(lines, {
    ...options,
    storeCreditEuro: storeApplied,
    giftCardEuro: giftApplied,
  })
  const roundedTotal = priced.total

  if (method === 'SPLIT') {
    const sc = splitAmounts?.cash ?? 0
    const sd = splitAmounts?.card ?? 0
    if (Math.abs(roundedTotal - sc - sd) > 0.02) {
      return { ok: false, error: 'split_mismatch'}
    }
  }

  const subtotal = priced.subtotalExcl
  const tax = priced.totalTax
  const createdAt = new Date()
  const kassa_client_uuid =
    options?.kassaClientUuid?.trim() ||
    (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${tenantSlug}-${createdAt.getTime()}`)

  const orderPayload: Record<string, unknown> = {
    tenant_slug: tenantSlug,
    kassa_client_uuid,
    customer_name: 'Winkel',
    status: 'confirmed',
    payment_status: 'paid',
    payment_method: method === 'SPLIT'? 'SPLIT': method,
    order_type: 'TAKEAWAY',
    subtotal,
    tax,
    total: roundedTotal,
    discount_amount: priced.discountEuro > 0 ? priced.discountEuro : 0,
    items: lines.map((l) => {
      const row = priced.lines.find((p) => p.key === l.sku.lineKey)
      return {
        product_id: l.sku.productId,
        variant_id: l.sku.variantId,
        category_id: l.sku.category_id,
        name: l.sku.name,
        price: l.sku.price,
        quantity: l.quantity,
        promo_buy: l.sku.promoBuy ?? null,
        promo_free: l.sku.promoFree ?? null,
        line_total: row?.payable ?? 0,
        btw_percentage: row?.vatRate ?? normalizeCategoryVatPercent(options?.tenantVatRate ?? 21, 21),
        article_number: l.sku.article_number,
        barcode: l.sku.barcode,
        size_label: l.sku.size_label,
        color_label: l.sku.color_label,
      }
    }),
    created_at: createdAt.toISOString(),
  }

  if (options?.loyaltyMemberId) {
    orderPayload.retail_loyalty_member_id = options.loyaltyMemberId
  }
  const redeemPts = options?.loyaltyRedeemPoints
  if (redeemPts != null && redeemPts > 0) {
    orderPayload.retail_loyalty_points_redeemed = Math.floor(redeemPts)
  }
  if (options?.kassaStaffId) {
    orderPayload.kassa_staff_id = options.kassaStaffId
  }

  if (method === 'SPLIT' && splitAmounts) {
    orderPayload.payment_split_cash = Math.round(splitAmounts.cash * 100) / 100
    orderPayload.payment_split_card = Math.round(splitAmounts.card * 100) / 100
  }
  if (options?.invoiceNumber) {
    orderPayload.retail_invoice_number = options.invoiceNumber
  }

  let insRes = await adminDb.insert('orders', orderPayload, {
    tenantSlug,
    select: 'id, order_number',
  })
  if (!insRes.ok && options?.invoiceNumber && /retail_invoice_number/i.test(insRes.error || '')) {
    delete orderPayload.retail_invoice_number
    insRes = await adminDb.insert('orders', orderPayload, {
      tenantSlug,
      select: 'id, order_number',
    })
  }

  let orderId: string | undefined
  let orderNumber: number | undefined
  let creditAlreadyOnOrder = 0

  if (!insRes.ok && isDuplicateKassaClientViolation(insRes.error)) {
    const existing = await fetchRetailOrderByKassaClientUuid(tenantSlug, kassa_client_uuid)
    if (!existing) {
      return { ok: false, error: 'duplicate_unresolved' }
    }
    if (Math.abs(existing.total - roundedTotal) > 0.02) {
      return { ok: false, error: 'checkout_cart_changed' }
    }
    orderId = existing.id
    orderNumber = existing.order_number
    creditAlreadyOnOrder = Number(existing.retail_store_credit_applied) || 0
  } else if (!insRes.ok) {
    return { ok: false, error: insRes.error || 'insert_failed' }
  } else {
    const raw = insRes.data as unknown
    const row = (Array.isArray(raw) ? raw[0] : raw) as
      | { id?: string; order_number?: number }
      | undefined
    orderNumber = row?.order_number != null ? Number(row.order_number) : undefined
    orderId = row?.id
  }

  if (!orderId || orderNumber == null || !(orderNumber > 0)) {
    return { ok: false, error: 'order_resolve_failed', priced }
  }

  const redeemRes = await applyRetailCheckoutRedemptions(tenantSlug, {
    orderId,
    orderNumber,
    storeApplied,
    giftApplied,
    storeCreditId: options?.storeCreditId,
    giftCardId: options?.giftCardId,
    creditAlreadyOnOrder,
    createdAtIso: createdAt.toISOString(),
  })
  if (!redeemRes.ok) {
    return {
      ok: false,
      error: redeemRes.error,
      orderNumber,
      orderId,
      priced,
    }
  }

  return { ok: true, orderNumber, orderId, priced }
}

/** Absolute voorraad wegschrijven nadat de bon al getoond is. Geen catalogus-refresh. */
export async function commitRetailStockQty(
  tenantSlug: string,
  sku: RetailPosSku,
  nextQty: number,
): Promise<boolean> {
  const res = await updateSkuStock(tenantSlug, sku, nextQty, undefined, { skipCatalogRefresh: true })
  if (!res.ok) {
    console.warn('[retail-kassa] voorraad niet bijgewerkt', sku.lineKey, res.error)
    return false
  }
  invalidateRetailPosSkuCache(tenantSlug)
  return true
}

/** @deprecated gebruik completeRetailSale */
export async function completeRetailCashSale(
  tenantSlug: string,
  lines: RetailCartLine[],
): Promise<{ ok: boolean; orderNumber?: number; error?: string }> {
  return completeRetailSale(tenantSlug, lines, 'CASH')
}

export async function applyRetailStockScanIncrement(
  tenantSlug: string,
  sku: RetailPosSku,
): Promise<{ ok: boolean; product?: RetailPosSku; sku?: RetailPosSku; error?: string }> {
  const nextQty = (sku.track_stock ? sku.stock_quantity : 0) + 1
  const res = await updateSkuStock(tenantSlug, sku, nextQty)
  return { ...res, product: res.sku }
}

/** Eerste scan onbekende EAN: product aanmaken (naam + prijs), daarna normale lookup. */
export async function createRetailSkuFromScan(
  tenantSlug: string,
  input: { barcode: string; name: string; price: number },
): Promise<{ ok: boolean; sku?: RetailPosSku; error?: string }> {
  const name = input.name.trim()
  const barcodeRaw = input.barcode.trim()
  const price = Math.round(Number(input.price) * 100) / 100
  if (!name || !barcodeRaw || !(price >= 0)) {
    return { ok: false, error: 'invalid_input'}
  }

  const catalog = await fetchRetailPosSkus(tenantSlug, { fresh: true })
  const existing = findRetailSkuByCode(catalog, barcodeRaw)
  if (existing) {
    return { ok: true, sku: existing }
  }

  const digits = barcodeRaw.replace(/\D/g, '')
  const storeBarcode = digits.length >= 8 ? digits : barcodeRaw

  const ins = await adminDb.insert(
    'menu_products',
    {
      tenant_slug: tenantSlug,
      name,
      description: '',
      price,
      barcode: storeBarcode,
      article_number: storeBarcode,
      is_active: true,
      track_stock: false,
      stock_quantity: 0,
      low_stock_threshold: 5,
      image_url: '',
      sort_order: 0,
    },
    { tenantSlug, select: PRODUCT_STOCK_SELECT },
  )
  if (!ins.ok) {
    return { ok: false, error: ins.error || 'insert_failed'}
  }

  const refreshed = await fetchRetailPosSkus(tenantSlug, { fresh: true })
  const sku = findRetailSkuByCode(refreshed, barcodeRaw) ?? refreshed[refreshed.length - 1]
  return sku ? { ok: true, sku } : { ok: false, error: 'sku_missing'}
}

/** CSV/Excel → menu_products (bestaande barcode wordt overgeslagen). */
export async function importRetailProductsBatch(
  tenantSlug: string,
  rows: RetailImportRow[],
): Promise<{ ok: boolean; created: number; skipped: number; failed: number }> {
  let created = 0
  let skipped = 0
  let failed = 0
  const catalog = await fetchRetailPosSkus(tenantSlug)
  const seenBarcodes = new Set<string>()
  for (const row of rows) {
    const bc = row.barcode.trim()
    if (seenBarcodes.has(bc) || findRetailSkuByCode(catalog, bc)) {
      skipped++
      continue
    }
    const ins = await adminDb.insert(
      'menu_products',
      {
        tenant_slug: tenantSlug,
        name: row.name.trim(),
        description: '',
        price: row.price,
        barcode: row.barcode,
        article_number: row.article_number?.trim() || row.barcode,
        is_active: true,
        track_stock: row.stock > 0,
        stock_quantity: row.stock,
        low_stock_threshold: 5,
        image_url: '',
        sort_order: 0,
      },
      { tenantSlug, select: 'id'},
    )
    if (!ins.ok) failed++
    else {
      created++
      seenBarcodes.add(bc)
    }
  }
  return { ok: created > 0 || (skipped > 0 && failed === 0), created, skipped, failed }
}

export async function updateRetailSkuPrice(
  tenantSlug: string,
  sku: RetailPosSku,
  price: number,
  name?: string,
): Promise<{ ok: boolean; sku?: RetailPosSku; error?: string }> {
  const nextPrice = Math.round(price * 100) / 100
  if (!(nextPrice >= 0)) return { ok: false, error: 'invalid_price'}

  const trimmedName = name?.trim()
  if (name !== undefined && !trimmedName) return { ok: false, error: 'invalid_name'}

  const id = sku.variantId ?? sku.productId
  const r = sku.variantId
    ? await adminDb.update(
        'menu_product_variants',
        { price_override: nextPrice },
        { id, tenant_slug: tenantSlug },
        { tenantSlug },
      )
    : await adminDb.update(
        'menu_products',
        {
          price: nextPrice,
          track_stock: false,
          ...(trimmedName ? { name: trimmedName } : {}),
          ...(sku.barcode && !sku.article_number ? { article_number: sku.barcode } : {}),
        },
        { id, tenant_slug: tenantSlug },
        { tenantSlug },
      )
  if (!r.ok) return { ok: false, error: r.error || 'update_failed'}

  if (trimmedName && sku.variantId) {
    const nameRes = await adminDb.update(
      'menu_products',
      { name: trimmedName },
      { id: sku.productId, tenant_slug: tenantSlug },
      { tenantSlug },
    )
    if (!nameRes.ok) return { ok: false, error: nameRes.error || 'update_failed'}
  }

  const refreshed = await fetchRetailPosSkus(tenantSlug, { fresh: true })
  const updated = refreshed.find((s) => s.lineKey === sku.lineKey)
  if (!updated) return { ok: false, error: 'sku_missing'}
  return { ok: true, sku: updated }
}

export async function applyRetailGoodsReceipt(
  tenantSlug: string,
  sku: RetailPosSku,
  payload: Pick<RetailScanPayload, 'quantity' |  'size_label' |  'color_label'>,
): Promise<{ ok: boolean; product?: RetailPosSku; sku?: RetailPosSku; error?: string }> {
  const add = Math.max(1, Math.floor(payload.quantity || 1))
  const nextQty = (sku.track_stock ? sku.stock_quantity : 0) + add
  const res = await updateSkuStock(tenantSlug, sku, nextQty, {
    size_label: payload.size_label ?? undefined,
    color_label: payload.color_label ?? undefined,
  })
  return { ...res, product: res.sku }
}
