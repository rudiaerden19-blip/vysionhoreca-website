import {
  salesReportMarginPerUnit,
} from '@/lib/sales-report/product-cost'
import type { SalesReportPayload } from '@/lib/sales-report/types'

type CostMap = Record<string, number | null>

const pendingSaves = new Set<Promise<void>>()

function storageKey(tenantSlug: string): string {
  return `vysion_sales_report_product_cost_${tenantSlug}`
}

function readMap(tenantSlug: string): CostMap {
  if (typeof window === 'undefined') return {}
  try {
    const raw = localStorage.getItem(storageKey(tenantSlug))
    if (!raw) return {}
    const parsed = JSON.parse(raw) as CostMap
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeMap(tenantSlug: string, map: CostMap): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(storageKey(tenantSlug), JSON.stringify(map))
  } catch {
    /* quota */
  }
}

export function readSalesReportStoredProductCost(
  tenantSlug: string,
  productId: string,
): number | null | undefined {
  const map = readMap(tenantSlug)
  if (!Object.prototype.hasOwnProperty.call(map, productId)) return undefined
  return map[productId]
}

/** Direct na invoer — blijft staan bij dag-/periode-wissel, ook als API traag is. */
export function writeSalesReportStoredProductCost(
  tenantSlug: string,
  productId: string,
  costPrice: number | null,
): void {
  const map = readMap(tenantSlug)
  if (costPrice == null) {
    delete map[productId]
  } else {
    map[productId] = costPrice
  }
  writeMap(tenantSlug, map)
}

export function trackSalesReportCostSave(job: Promise<void>): void {
  pendingSaves.add(job)
  void job.finally(() => {
    pendingSaves.delete(job)
  })
}

export async function flushPendingSalesReportCostSaves(): Promise<void> {
  if (pendingSaves.size === 0) return
  await Promise.all([...pendingSaves])
}

export function applyStoredCostsToSalesReportPayload(
  tenantSlug: string,
  payload: SalesReportPayload,
): SalesReportPayload {
  const map = readMap(tenantSlug)
  if (Object.keys(map).length === 0) return payload

  const rows = payload.rows.map((row) => {
    if (!row.productId) return row
    if (!Object.prototype.hasOwnProperty.call(map, row.productId)) return row
    const purchase = map[row.productId] ?? null
    const margin = salesReportMarginPerUnit(row.avgSaleUnitPrice, purchase)
    return {
      ...row,
      purchaseUnitPrice: purchase,
      marginPerUnit: margin,
    }
  })

  return { ...payload, rows }
}