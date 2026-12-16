import type { SupabaseClient } from '@supabase/supabase-js'
import { isTheLagoonTenant } from '@/lib/lagoon-kitchen-screen'
import type {
  SalesReportCategoryRow,
  SalesReportProductRow,
} from '@/lib/sales-report/aggregate'
import type {
  SalesReportPayload,
  SalesReportQuery,
  SalesReportVatFilter,
} from '@/lib/sales-report/types'

let aggregateRpcKnown: boolean | null = null

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

const PAYMENT_LABELS: Record<string, string> = {
  cash: 'Contant',
  card: 'PIN / kaart',
  bancontact: 'Bancontact',
  online: 'Online betaling',
  unknown: 'Onbekend',
}

type RpcProduct = {
  product_id: string | null
  item_name: string
  quantity: number
  gross_incl: number
  net_excl: number
  order_count: number
}

type RpcVat = {
  vat_rate: number
  gross_incl: number
  net_excl: number
  quantity: number
}

type RpcPay = {
  pay_key: string
  amount_incl: number
  order_count: number
}

type RpcResult = {
  products: RpcProduct[]
  vat_subtotals: RpcVat[]
  payments: RpcPay[]
  order_count: number
  total_gross: number
  total_net: number
  total_qty: number
}

async function salesReportAggregateRpcReady(client: SupabaseClient): Promise<boolean> {
  if (aggregateRpcKnown != null) return aggregateRpcKnown
  const { error } = await client.rpc('sales_report_products_aggregate', {
    p_tenant_slug: '__probe__',
    p_start: '1970-01-01T00:00:00Z',
    p_end: '1970-01-01T00:00:01Z',
    p_vat_filter: 'all',
    p_default_btw: 6,
  })
  if (!error) {
    aggregateRpcKnown = true
    return true
  }
  const msg = error.message?.toLowerCase() ?? ''
  if (msg.includes('does not exist') || msg.includes('could not find the function')) {
    aggregateRpcKnown = false
    return false
  }
  aggregateRpcKnown = true
  return true
}

export function canUseSalesReportProductsSql(
  tenantSlug: string,
  query: SalesReportQuery,
): boolean {
  if (isTheLagoonTenant(tenantSlug)) return false
  if (query.dimension !== 'products') return false
  if (query.timeGrain !== 'total') return false
  if (query.weekday != null) return false
  if (query.staffId) return false
  return true
}

export async function loadSalesReportProductsViaSql(
  client: SupabaseClient,
  tenantSlug: string,
  startUTC: string,
  endUTC: string,
  query: SalesReportQuery,
  products: SalesReportProductRow[],
  _categories: SalesReportCategoryRow[],
  defaultBtw: number,
): Promise<SalesReportPayload | null> {
  if (!canUseSalesReportProductsSql(tenantSlug, query)) return null
  const ready = await salesReportAggregateRpcReady(client)
  if (!ready) return null

  const vatFilter: string =
    query.vatFilter === 'all' ? 'all' : String(query.vatFilter)

  const { data, error } = await client.rpc('sales_report_products_aggregate', {
    p_tenant_slug: tenantSlug,
    p_start: startUTC,
    p_end: endUTC,
    p_vat_filter: vatFilter,
    p_default_btw: defaultBtw,
  })

  if (error) {
    console.error('sales_report_products_aggregate:', error.message)
    return null
  }

  const raw = data as RpcResult
  if (!raw || typeof raw !== 'object') return null

  const productById = new Map(products.map((p) => [p.id, p]))
  const productLines = Array.isArray(raw.products) ? raw.products : []

  const payLinesPreview = (Array.isArray(raw.payments) ? raw.payments : []).map((p) =>
    round2(Number(p.amount_incl) || 0),
  )
  const paymentTotalPreview = round2(
    payLinesPreview.reduce((s, n) => s + n, 0),
  )

  const totalGross = round2(Number(raw.total_gross) || 0)
  const totalNet = round2(Number(raw.total_net) || 0)
  const totalQty = Number(raw.total_qty) || 0
  const uniqueOrderCount = Number(raw.order_count) || 0

  if (
    productLines.length === 0 &&
    (paymentTotalPreview > 0.01 || uniqueOrderCount > 0)
  ) {
    console.warn(
      'sales_report_products_aggregate: geen productregels met wél betalingen — fallback Node',
    )
    return null
  }

  if (totalGross < 0.01 && paymentTotalPreview > 0.01) {
    console.warn(
      'sales_report_products_aggregate: brutoomzet 0 met betalingen — fallback Node',
    )
    return null
  }

  const rows = productLines.map((line) => {
    const pid =
      line.product_id && String(line.product_id).trim() !== ''
        ? String(line.product_id)
        : null
    const catalogProduct = pid ? productById.get(pid) : undefined
    const label = catalogProduct?.name ?? line.item_name ?? 'Onbekend product'
    const key = pid && catalogProduct ? `p:${pid}` : `n:${label.toLowerCase()}`
    const gross = round2(Number(line.gross_incl) || 0)
    const net = round2(Number(line.net_excl) || 0)
    const qty = Number(line.quantity) || 0
    const orderCount = Number(line.order_count) || 0
    const catalog = catalogProduct ? Number(catalogProduct.price) || null : null
    const purchase =
      catalogProduct?.cost_price != null ? Number(catalogProduct.cost_price) : null
    const avgSale = qty > 0 ? round2(gross / qty) : null
    const margin =
      avgSale != null && purchase != null && Number.isFinite(purchase)
        ? round2(avgSale - purchase)
        : null

    return {
      key,
      productId: pid && catalogProduct ? pid : null,
      periodKey: null,
      label,
      pctGrossShare: totalGross > 0 ? round2((gross / totalGross) * 100) : 0,
      pctOrders: uniqueOrderCount > 0 ? round2((orderCount / uniqueOrderCount) * 100) : 0,
      pctQuantity: totalQty > 0 ? round2((qty / totalQty) * 100) : 0,
      salesIncl: gross,
      grossIncl: gross,
      netExcl: net,
      orderCount,
      quantity: qty,
      catalogUnitPrice: catalog,
      avgSaleUnitPrice: avgSale,
      purchaseUnitPrice: purchase,
      marginPerUnit: margin,
    }
  })

  rows.sort((a, b) => b.grossIncl - a.grossIncl)

  const vatSubtotals = (Array.isArray(raw.vat_subtotals) ? raw.vat_subtotals : []).map(
    (v) => {
      const gross = round2(Number(v.gross_incl) || 0)
      const net = round2(Number(v.net_excl) || 0)
      return {
        vatRate: Number(v.vat_rate) || defaultBtw,
        salesIncl: gross,
        grossIncl: gross,
        netExcl: net,
        quantity: Number(v.quantity) || 0,
      }
    },
  )

  const payLines = (Array.isArray(raw.payments) ? raw.payments : []).map((p) => {
    const key = String(p.pay_key || 'unknown')
    return {
      key,
      label: PAYMENT_LABELS[key] ?? (key ? key.charAt(0).toUpperCase() + key.slice(1) : 'Onbekend'),
      amountIncl: round2(Number(p.amount_incl) || 0),
      orderCount: Number(p.order_count) || 0,
    }
  })

  const paymentTotal = round2(payLines.reduce((s, l) => s + l.amountIncl, 0))

  return {
    rows,
    totals: {
      key: 'total',
      productId: null,
      periodKey: null,
      label: 'Totaal',
      pctGrossShare: totalGross > 0 ? 100 : 0,
      pctOrders: uniqueOrderCount > 0 ? 100 : 0,
      pctQuantity: totalQty > 0 ? 100 : 0,
      salesIncl: totalGross,
      grossIncl: totalGross,
      netExcl: totalNet,
      orderCount: uniqueOrderCount,
      quantity: totalQty,
      catalogUnitPrice: null,
      avgSaleUnitPrice: null,
      purchaseUnitPrice: null,
      marginPerUnit: null,
    },
    vatSubtotals,
    paymentSummary: {
      lines: payLines,
      totalIncl: paymentTotal,
      orderCount: uniqueOrderCount,
    },
    meta: {
      from: query.from,
      to: query.to,
      orderCount: uniqueOrderCount,
    },
  }
}