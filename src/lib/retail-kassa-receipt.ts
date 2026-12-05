import type { TenantSettings } from '@/lib/admin-api'
import type { KassaCartItem, KassaLastOrderReceipt, KassaPaymentMethod } from '@/lib/kassa-cart-types'
import { normalizeCategoryVatPercent } from '@/lib/order-vat'
import {
  appLocaleToBcp47,
  escapeReceiptHtml,
  KASSA_PRINT_RECEIPT_STYLES,
  printReceiptHtmlDocument,
} from '@/lib/print-receipt-html'
import type { RetailCartLine } from '@/lib/retail-kassa-pos'
import { allocateRetailPromoCharges } from '@/lib/retail-promo'
import type { RetailSalePrice } from '@/lib/retail-sale-pricing'
import {
  buildRetailKassaReceiptHtmlBody,
  buildRetailThermalBonLines as buildRetailThermalBonLinesCore,
  formatStoreDisplayName,
  retailTicketEanForOrder,
  RETAIL_RECEIPT_PRINT_STYLES,
} from '@/lib/retail-kassa/receipt-layout'
import { buildRetailPrintAgentOrderData } from '@/lib/retail-print-agent-order-data'
import {
  isAndroidTabletPrintClient,
  openCashDrawer,
  sendToVysionPrintAgent,
} from '@/lib/vysion-print-agent-client'

export type RetailReceiptI18n = {
  defaultBusinessName: string
  orderTypeTakeaway: string
  receiptNo: string
  invoiceTitle: string
  invoiceNo: string
  customerVatLabel: (vatNumber: string) => string
  telPrefix: string
  subtotal: string
  vatLabel: (rate: number) => string
  total: string
  paidWith: string
  payCash: string
  payCard: string
  payIdeal: string
  payBancontact: string
  paidSplit: (cash: string, card: string) => string
  businessVatLabel: (vatNumber: string) => string
  thanks: string
  draftBanner: string
  draftNotPaid: string
  draftFooter: string
  helpedByLine?: (name: string) => string
  /** Regel vóór voornaam medewerker (winkelkassa bon). */
  helpedByIntro?: string
  loyaltyPassLabel?: (name: string) => string
  loyaltyEarnedLine?: (points: number) => string
  loyaltyRedeemedLine?: (points: number) => string
  loyaltyBalanceLine?: (points: number) => string
  receiptBonNrPrefix: string
  /** Bovenaan e-mail-PDF (winkelkassa). */
  receiptDocumentTitle: string
  sectionOrderBar: string
  sectionTotalBar: string
  sectionVatBar: string
  receivedLabel: string
  changeLabel: string
  payPin: string
  paymentMethodLine: (method: string) => string
  vatSingleLabel: string
  vatColBtwPct: string
  vatColBtw: string
  vatColExcl: string
  vatColIncl: string
  thanksFarewell: string
  receiptDiscount: string
  promoThirdFree?: string
  promoLine?: string
}

function retailLineToCartItem(line: RetailCartLine, freeAssigned = 0): KassaCartItem {
  return {
    product: {
      tenant_slug: '',
      category_id: null,
      name: line.sku.name,
      description: '',
      price: line.sku.price,
      image_url: '',
      is_active: true,
      is_popular: false,
      sort_order: 0,
      allergens: [],
      id: line.sku.productId,
      article_number: line.sku.article_number,
      barcode: line.sku.barcode,
      size_label: line.sku.size_label,
      color_label: line.sku.color_label,
      retail_promo_buy: line.sku.promoBuy ?? null,
      retail_promo_free: line.sku.promoFree ?? null,
      retail_promo_free_assigned: freeAssigned,
      retail_sale_unit: line.sku.saleUnit === 'kg' ? 'kg' : 'stuk',
    },
    quantity: line.quantity,
    cartKey: line.sku.lineKey,
  }
}

export function buildRetailLastOrderReceipt(
  lines: RetailCartLine[],
  method: KassaPaymentMethod,
  orderNumber: number,
  tenantDefaultBtw: number,
  splitAmounts?: { cash: number; card: number },
  loyaltyDiscountEuro?: number,
  helpedByStaffName?: string | null,
  priced?: RetailSalePrice | null,
): KassaLastOrderReceipt {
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
  const gross = Math.round(lines.reduce((s, l) => s + (promoCharges.get(l.sku.lineKey)?.payable ?? 0), 0) * 100) / 100
  const discount = Math.round(Math.min(Math.max(0, loyaltyDiscountEuro ?? 0), gross) * 100) / 100
  const total = priced ? priced.total : Math.round((gross - discount) * 100) / 100
  const vatRate = normalizeCategoryVatPercent(tenantDefaultBtw, 21)
  const subtotal = priced
    ? priced.subtotalExcl
    : Math.round((total / (1 + vatRate / 100)) * 100) / 100
  const tax = priced ? priced.totalTax : Math.round((total - subtotal) * 100) / 100
  const vatSplit =
    priced && priced.vatSplit.length > 0
      ? priced.vatSplit
      : [{ rate: vatRate, baseExcl: subtotal, tax }]
  return {
    orderNumber,
    items: lines.map((line) =>
      retailLineToCartItem(line, promoCharges.get(line.sku.lineKey)?.freeQty ?? 0),
    ),
    total,
    subtotalExclVat: subtotal,
    totalTax: tax,
    vatSplit,
    paymentMethod: method,
    splitCash: method === 'SPLIT'? splitAmounts?.cash : undefined,
    splitCard: method === 'SPLIT'? splitAmounts?.card : undefined,
    orderType: 'TAKEAWAY',
    tableNumber: '',
    createdAt: new Date(),
    helpedByStaffName: helpedByStaffName?.trim() || null,
  }
}

function retailReceiptDateStr(order: KassaLastOrderReceipt, locale: string): string {
  return order.createdAt.toLocaleString(appLocaleToBcp47(locale), {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function buildRetailThermalBonLines(opts: {
  tenantInfo: TenantSettings | null
  order: KassaLastOrderReceipt
  labels: RetailReceiptI18n
  locale: string
  draft?: boolean
}): string[] {
  return buildRetailThermalBonLinesCore({
    ...opts,
    dateStr: retailReceiptDateStr(opts.order, opts.locale),
  })
}

export type RetailPrintReceiptResult =
  | { ok: true }
  | { ok: false; error: string; fallbackHtml: string }

/** Zelfde regel als horeca: alleen echte contantbetaling, geen conceptbon, geen splits PIN+contant. */
export function retailKassaOpensCashDrawerWithPrint(
  order: KassaLastOrderReceipt,
  draft?: boolean,
): boolean {
  if (draft) return false
  return ['CASH', 'cash', 'CONTANT', 'contant'].includes(String(order.paymentMethod || ''))
}

/** USB-spool los na /drawer vóór RAW-bon — anders blijft lade geblokkeerd tot print klaar is. */
const RETAIL_DRAWER_BEFORE_PRINT_SETTLE_MS = 600

async function retailKickCashDrawerBeforeBon(): Promise<void> {
  await openCashDrawer()
  await new Promise<void>((resolve) => {
    setTimeout(resolve, RETAIL_DRAWER_BEFORE_PRINT_SETTLE_MS)
  })
}

export function buildRetailKassaReceiptHtmlDocument(opts: {
  tenantInfo: TenantSettings | null
  order: KassaLastOrderReceipt
  labels: RetailReceiptI18n
  locale: string
  draft?: boolean
}): string {
  const { tenantInfo, order, labels, locale } = opts
  const isDraft = !!opts.draft
  const invoice = order.retailCustomerInvoice
  const receiptRefDisplay = isDraft
    ? '—'
    : order.checkoutReference ?? (order.orderNumber > 0 ? String(order.orderNumber) : '—')
  const refLabel = invoice ? labels.invoiceNo : labels.receiptNo
  const docTitle = `${refLabel}${receiptRefDisplay}`
  const body = buildRetailKassaReceiptHtmlBody({
    tenantInfo,
    order,
    labels,
    isDraft,
    dateStr: retailReceiptDateStr(order, locale),
  })
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${escapeReceiptHtml(docTitle)}</title><style>${KASSA_PRINT_RECEIPT_STYLES}\n${RETAIL_RECEIPT_PRINT_STYLES}</style></head><body>${body}</body></html>`
}

export async function printRetailKassaReceipt(opts: {
  tenantInfo: TenantSettings | null
  order: KassaLastOrderReceipt
  labels: RetailReceiptI18n
  locale: string
  draft?: boolean
}): Promise<RetailPrintReceiptResult> {
  const { tenantInfo, order, labels, locale } = opts
  const isDraft = !!opts.draft

  const bonLines = buildRetailThermalBonLines({
    tenantInfo,
    order,
    labels,
    locale,
    draft: isDraft,
  })

  const isCash = retailKassaOpensCashDrawerWithPrint(order, isDraft)

  /**
   * BTW-factuur: géén orderData — agent gebruikt dan rijke layout en mist factuurblok uit bonInhoud.
   * Normale verkoop: orderData → zelfde ESC/POS-pad als horeca (geen bonInhoud-only dubbele hoogte).
   */
  const isRetailVatInvoice = !!order.retailCustomerInvoice
  const printOrderData = isRetailVatInvoice
    ? undefined
    : buildRetailPrintAgentOrderData(order, labels, tenantInfo)

  const bonInhoudForAgent =
    printOrderData ? '' : bonLines.join('\n')

  if (isCash) {
    await retailKickCashDrawerBeforeBon()
  }

  const printResult = await sendToVysionPrintAgent(
    {
      winkelnaam: formatStoreDisplayName(tenantInfo?.business_name || labels.defaultBusinessName),
      bonInhoud: bonInhoudForAgent,
      ...(printOrderData ? { orderData: printOrderData } : {}),
      businessInfo: {
        name: formatStoreDisplayName(tenantInfo?.business_name || labels.defaultBusinessName),
        address: tenantInfo?.address ?? undefined,
        postalCode: tenantInfo?.postal_code ?? undefined,
        city: tenantInfo?.city ?? undefined,
        phone: tenantInfo?.phone ?? undefined,
        vatNumber: tenantInfo?.btw_number ?? undefined,
        website: tenantInfo?.website ?? undefined,
        vatRate: normalizeCategoryVatPercent(tenantInfo?.btw_percentage ?? 21, 21),
      },
      copies: 1,
      openDrawer: false,
      companionKitchen: false,
      receiptMode: 'kassa',
    },
    'http://127.0.0.1:9742',
    {
      postAttempts: 1,
      postTimeoutMs: 25_000,
    },
  )

  if (printResult.ok) return { ok: true }

  const receiptHtml = buildRetailKassaReceiptHtmlDocument({
    tenantInfo,
    order,
    labels,
    locale,
    draft: isDraft,
  })

  return { ok: false, error: printResult.error, fallbackHtml: receiptHtml }
}

export function tryBrowserPrintFallback(html: string): void {
  if (!html || isAndroidTabletPrintClient()) return
  printReceiptHtmlDocument(html)
}

export { retailTicketEanForOrder } from '@/lib/retail-kassa/receipt-layout'
