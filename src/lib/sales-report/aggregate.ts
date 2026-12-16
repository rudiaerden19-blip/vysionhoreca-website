import {
  orderCountsTowardRevenueAndZReport,
  type Order,
} from '@/lib/admin-api-order-helpers'
import { getBelgiumWeekdayMon0 } from '@/lib/belgium-date-bounds'
import { resolveTenantFiscalDay } from '@/lib/lagoon-fiscal-day'
import { orderItemDisplayName, orderItemLineTotalEur } from '@/lib/order-items-display'
import {
  normalizeCategoryVatPercent,
  normalizeOrderTypeForVat,
  resolveVatRateForOrderItem,
  type CategoryVatPercent,
} from '@/lib/order-vat'
import type { ZReportVatContext } from '@/lib/z-report-vat-context'
import type { TenantHourRow } from '@/lib/tenant-business-day'
import { buildSalesReportPaymentSummary } from '@/lib/sales-report/payments'
import type {
  SalesReportDimension,
  SalesReportMoneyRow,
  SalesReportPayload,
  SalesReportQuery,
  SalesReportTimeGrain,
  SalesReportVatFilter,
  SalesReportVatSubtotal,
} from '@/lib/sales-report/types'

export type SalesReportProductRow = {
  id: string
  name: string
  price: number
  cost_price: number | null
  category_id: string | null
}

export type SalesReportCategoryRow = {
  id: string
  name: string
}

type LineBucket = {
  key: string
  label: string
  grossIncl: number
  netExcl: number
  quantity: number
  orderIds: Set<string>
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function parseItems(raw: unknown): unknown[] {
  if (!raw) return []
  if (Array.isArray(raw)) return raw
  if (typeof raw === 'string') {
    try {
      const p = JSON.parse(raw) as unknown
      return Array.isArray(p) ? p : []
    } catch {
      return []
    }
  }
  return []
}

function lineProductId(line: Record<string, unknown>): string | null {
  const id = line.product_id ?? line.productId
  if (id == null || String(id).trim() === '') return null
  return String(id)
}

function isModifierLine(line: Record<string, unknown>, categoryNameByProduct: Map<string, string>): boolean {
  const name = orderItemDisplayName(line).toLowerCase()
  if (name.includes('modifier') || name.startsWith('+')) return true
  const pid = lineProductId(line)
  if (!pid) return false
  const cat = categoryNameByProduct.get(pid)?.toLowerCase() ?? ''
  return cat.includes('modifier')
}

function mapVatFilterToRate(filter: SalesReportVatFilter): CategoryVatPercent | null {
  if (filter === 'all') return null
  if (filter === 19) return 21
  return normalizeCategoryVatPercent(filter, 21)
}

function vatRateMatchesLine(
  lineRate: CategoryVatPercent,
  filter: SalesReportVatFilter,
): boolean {
  if (filter === 'all') return true
  const wanted = mapVatFilterToRate(filter)
  if (wanted == null) return true
  if (filter === 19) return lineRate === 21
  return lineRate === wanted
}

function periodKeyForFiscal(fiscalYmd: string, grain: SalesReportTimeGrain): string {
  if (grain === 'day') return fiscalYmd
  if (grain === 'month') return fiscalYmd.slice(0, 7)
  return 'total'
}

function formatPeriodLabel(periodKey: string, grain: SalesReportTimeGrain): string {
  if (grain === 'day' && /^\d{4}-\d{2}-\d{2}$/.test(periodKey)) {
    const [y, m, d] = periodKey.split('-')
    return `${d}-${m}-${y}`
  }
  if (grain === 'month' && /^\d{4}-\d{2}$/.test(periodKey)) {
    const [y, m] = periodKey.split('-')
    return `${m}-${y}`
  }
  return periodKey
}

function emptyBucket(key: string, label: string): LineBucket {
  return {
    key,
    label,
    grossIncl: 0,
    netExcl: 0,
    quantity: 0,
    orderIds: new Set(),
  }
}

function bucketForDimension(
  dimension: SalesReportDimension,
  line: Record<string, unknown>,
  categoryById: Map<string, SalesReportCategoryRow>,
  productById: Map<string, SalesReportProductRow>,
  categoryNameByProduct: Map<string, string>,
): LineBucket {
  if (dimension === 'products') {
    const pid = lineProductId(line)
    if (pid && productById.has(pid)) {
      const p = productById.get(pid)!
      return emptyBucket(`p:${pid}`, p.name)
    }
    const label = orderItemDisplayName(line) || 'Onbekend product'
    return emptyBucket(`n:${label.toLowerCase()}`, label)
  }

  if (isModifierLine(line, categoryNameByProduct)) {
    return emptyBucket('grp:modifiers', 'Modifiers')
  }

  const pid = lineProductId(line)
  let categoryId: string | null = null
  if (pid && productById.has(pid)) {
    categoryId = productById.get(pid)!.category_id
  }
  const cat = categoryId ? categoryById.get(categoryId) : undefined
  if (cat) return emptyBucket(`c:${cat.id}`, cat.name)
  return emptyBucket('grp:misc', 'Diversen')
}

function buildVatSubtotals(
  orders: Order[],
  tenantSlug: string,
  hours: TenantHourRow[],
  query: Pick<SalesReportQuery, 'from' | 'to' | 'weekday' | 'staffId'>,
  tenantDefaultBtw: number,
  vatCtx: ZReportVatContext | null,
): SalesReportVatSubtotal[] {
  const acc = new Map<number, SalesReportVatSubtotal>()

  for (const order of orders) {
    if (!orderCountsTowardRevenueAndZReport(order)) continue
    const created = String(order.created_at || '')
    const fiscal = resolveTenantFiscalDay(tenantSlug, created, hours)
    if (!fiscal || fiscal < query.from || fiscal > query.to) continue
    const staffOnOrder = String((order as { kassa_staff_id?: string | null }).kassa_staff_id || '')
    if (query.staffId && staffOnOrder !== query.staffId) continue
    if (query.weekday != null) {
      const [y, m, d] = fiscal.split('-').map(Number)
      const dow = getBelgiumWeekdayMon0(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)))
      if (dow !== query.weekday) continue
    }

    const orderType = normalizeOrderTypeForVat(order.order_type)
    for (const raw of parseItems((order as { items?: unknown }).items)) {
      if (!raw || typeof raw !== 'object') continue
      const line = raw as Record<string, unknown>
      const rate = resolveVatRateForOrderItem(line, tenantDefaultBtw, orderType, vatCtx)
      const gross = orderItemLineTotalEur(line)
      if (gross <= 0) continue
      const net = gross / (1 + rate / 100)
      const q = Number(line.quantity) || 1
      const cur = acc.get(rate) ?? {
        vatRate: rate,
        salesIncl: 0,
        grossIncl: 0,
        netExcl: 0,
        quantity: 0,
      }
      cur.salesIncl = round2(cur.salesIncl + gross)
      cur.grossIncl = round2(cur.grossIncl + gross)
      cur.netExcl = round2(cur.netExcl + net)
      cur.quantity += q
      acc.set(rate, cur)
    }
  }

  return [...acc.values()].sort((a, b) => a.vatRate - b.vatRate)
}

export function buildSalesReport(
  orders: Order[],
  products: SalesReportProductRow[],
  categories: SalesReportCategoryRow[],
  tenantSlug: string,
  hours: TenantHourRow[],
  query: SalesReportQuery,
  tenantDefaultBtw: number,
  vatCtx: ZReportVatContext | null,
): SalesReportPayload {
  const productById = new Map(products.map((p) => [p.id, p]))
  const categoryById = new Map(categories.map((c) => [c.id, c]))
  const categoryNameByProduct = new Map<string, string>()
  for (const p of products) {
    if (!p.category_id) continue
    const cat = categoryById.get(p.category_id)
    if (cat) categoryNameByProduct.set(p.id, cat.name)
  }

  const grain = query.timeGrain ?? 'total'
  const buckets = new Map<string, LineBucket>()
  const orderIdsGlobal = new Set<string>()

  for (const order of orders) {
    if (!orderCountsTowardRevenueAndZReport(order)) continue
    const created = String(order.created_at || '')
    const fiscal = resolveTenantFiscalDay(tenantSlug, created, hours)
    if (!fiscal || fiscal < query.from || fiscal > query.to) continue
    const staffOnOrder = String((order as { kassa_staff_id?: string | null }).kassa_staff_id || '')
    if (query.staffId && staffOnOrder !== query.staffId) continue
    if (query.weekday != null) {
      const [y, m, d] = fiscal.split('-').map(Number)
      const dow = getBelgiumWeekdayMon0(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)))
      if (dow !== query.weekday) continue
    }

    const orderId = String(order.id || created)
    const periodKey = periodKeyForFiscal(fiscal, grain)
    const orderType = normalizeOrderTypeForVat(order.order_type)

    for (const raw of parseItems((order as { items?: unknown }).items)) {
      if (!raw || typeof raw !== 'object') continue
      const line = raw as Record<string, unknown>
      const rate = resolveVatRateForOrderItem(line, tenantDefaultBtw, orderType, vatCtx)
      if (!vatRateMatchesLine(rate, query.vatFilter)) continue

      const gross = orderItemLineTotalEur(line)
      if (gross <= 0) continue
      const net = gross / (1 + rate / 100)
      const q = Number(line.quantity) || 1

      const bucket = bucketForDimension(
        query.dimension,
        line,
        categoryById,
        productById,
        categoryNameByProduct,
      )
      const compositeKey =
        grain === 'total' ? bucket.key : `${periodKey}|${bucket.key}`
      const cur =
        buckets.get(compositeKey) ??
        emptyBucket(
          compositeKey,
          grain === 'total' ? bucket.label : bucket.label,
        )
      cur.grossIncl = round2(cur.grossIncl + gross)
      cur.netExcl = round2(cur.netExcl + net)
      cur.quantity += q
      cur.orderIds.add(orderId)
      buckets.set(compositeKey, cur)
      orderIdsGlobal.add(orderId)
    }
  }

  type RowBuild = {
    bucket: LineBucket
    periodKey: string | null
    groupKey: string
    groupLabel: string
  }

  const builds: RowBuild[] = []
  for (const [compositeKey, b] of buckets) {
    if (grain === 'total') {
      builds.push({
        bucket: b,
        periodKey: null,
        groupKey: compositeKey,
        groupLabel: b.label,
      })
      continue
    }
    const pipe = compositeKey.indexOf('|')
    const pKey = pipe >= 0 ? compositeKey.slice(0, pipe) : compositeKey
    const gKey = pipe >= 0 ? compositeKey.slice(pipe + 1) : compositeKey
    builds.push({
      bucket: b,
      periodKey: pKey,
      groupKey: gKey,
      groupLabel: b.label,
    })
  }

  const pctScope = new Map<string, { gross: number; orders: Set<string>; qty: number }>()
  for (const row of builds) {
    const scope = row.periodKey ?? 'total'
    const cur = pctScope.get(scope) ?? { gross: 0, orders: new Set<string>(), qty: 0 }
    cur.gross = round2(cur.gross + row.bucket.grossIncl)
    for (const oid of row.bucket.orderIds) cur.orders.add(oid)
    cur.qty += row.bucket.quantity
    pctScope.set(scope, cur)
  }

  const totalGross = round2([...buckets.values()].reduce((s, b) => s + b.grossIncl, 0))
  const totalNet = round2([...buckets.values()].reduce((s, b) => s + b.netExcl, 0))
  const totalQty = [...buckets.values()].reduce((s, b) => s + b.quantity, 0)
  const uniqueOrderCount = orderIdsGlobal.size

  const rows: SalesReportMoneyRow[] = builds
    .map((row) => {
      const b = row.bucket
      const scope = pctScope.get(row.periodKey ?? 'total')
      const scopeGross = scope?.gross ?? totalGross
      const scopeOrders = scope?.orders.size ?? uniqueOrderCount
      const scopeQty = scope?.qty ?? totalQty

      const pid = row.groupKey.startsWith('p:') ? row.groupKey.slice(2) : null
      const product = pid ? productById.get(pid) : undefined
      const catalog = product ? Number(product.price) || null : null
      const purchase = product?.cost_price != null ? Number(product.cost_price) : null
      const avgSale = b.quantity > 0 ? round2(b.grossIncl / b.quantity) : null
      const margin =
        avgSale != null && purchase != null && Number.isFinite(purchase)
          ? round2(avgSale - purchase)
          : null

      const periodLabel =
        row.periodKey && grain !== 'total'
          ? formatPeriodLabel(row.periodKey, grain)
          : null
      const label =
        periodLabel != null ? `${periodLabel} · ${row.groupLabel}` : row.groupLabel

      return {
        key: b.key,
        productId: pid,
        periodKey: row.periodKey,
        label,
        pctGrossShare: scopeGross > 0 ? round2((b.grossIncl / scopeGross) * 100) : 0,
        pctOrders: scopeOrders > 0 ? round2((b.orderIds.size / scopeOrders) * 100) : 0,
        pctQuantity: scopeQty > 0 ? round2((b.quantity / scopeQty) * 100) : 0,
        salesIncl: b.grossIncl,
        grossIncl: b.grossIncl,
        netExcl: b.netExcl,
        orderCount: b.orderIds.size,
        quantity: b.quantity,
        catalogUnitPrice: catalog,
        avgSaleUnitPrice: avgSale,
        purchaseUnitPrice: purchase,
        marginPerUnit: margin,
      }
    })
    .sort((a, b) => {
      if (a.periodKey && b.periodKey && a.periodKey !== b.periodKey) {
        return a.periodKey < b.periodKey ? 1 : -1
      }
      return b.grossIncl - a.grossIncl
    })

  const totals: SalesReportMoneyRow = {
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
  }

  const vatSubtotals = buildVatSubtotals(
    orders,
    tenantSlug,
    hours,
    query,
    tenantDefaultBtw,
    vatCtx,
  )

  const paymentSummary = buildSalesReportPaymentSummary(orders)

  return {
    rows,
    totals,
    vatSubtotals,
    paymentSummary,
    meta: { from: query.from, to: query.to, orderCount: uniqueOrderCount },
  }
}