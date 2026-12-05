import type { RetailPosSku } from '@/lib/retail-pos-catalog'

export type RetailSaleUnit = 'stuk' | 'doos' | 'bak' | 'pallet' | 'kg'

export function retailSkuSaleUnit(sku: Pick<RetailPosSku, 'saleUnit'>): RetailSaleUnit {
  const u = sku.saleUnit
  if (u === 'kg' || u === 'doos' || u === 'bak' || u === 'pallet') return u
  return 'stuk'
}

export function retailSkuSoldByWeightKg(sku: Pick<RetailPosSku, 'saleUnit'>): boolean {
  return retailSkuSaleUnit(sku) === 'kg'
}

/** Mandregel: unieke key per weging (niet samenvoegen). */
export function retailWeightedCartLineKey(sku: Pick<RetailPosSku, 'productId' | 'variantId'>, atMs = Date.now()): string {
  const v = sku.variantId ?? 'base'
  return `w:${sku.productId}:${v}:${atMs}`
}

export function parseRetailWeightKgInput(raw: string): number | null {
  const t = raw.trim().replace(/\s+/g, '').replace(',', '.')
  if (!t) return null
  const n = Number(t)
  if (!Number.isFinite(n) || n <= 0) return null
  return clampRetailWeightKg(n)
}

export function clampRetailWeightKg(kg: number): number {
  return Math.round(Math.max(0, kg) * 1000) / 1000
}

export function retailPayableForWeightLine(pricePerKg: number, weightKg: number): number {
  const p = Number(pricePerKg) || 0
  const w = clampRetailWeightKg(weightKg)
  return Math.round(p * w * 100) / 100
}

export function formatRetailWeightKgDisplay(kg: number, locale = 'nl'): string {
  const n = clampRetailWeightKg(kg)
  return n.toLocaleString(locale, { minimumFractionDigits: 3, maximumFractionDigits: 3 })
}

export function filterRetailFruitSkus(skus: RetailPosSku[]): RetailPosSku[] {
  return skus
    .filter((s) => retailSkuSoldByWeightKg(s) && s.price > 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'nl'))
}