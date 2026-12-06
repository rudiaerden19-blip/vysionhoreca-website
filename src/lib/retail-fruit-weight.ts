import type { RetailPosSku } from '@/lib/retail-pos-catalog'

/** Kassa-knop Groente of Vis (allebei per kg). */
export type RetailKgNav = 'groente' | 'vis'

export function normalizeRetailKgNav(raw: string | null | undefined): RetailKgNav {
  const v = (raw || '').trim().toLowerCase()
  return v === 'vis' ? 'vis' : 'groente'
}

export function retailSkuSoldByWeightKg(sku: Pick<RetailPosSku, 'saleUnit'>): boolean {
  return sku.saleUnit === 'kg'
}

export function retailWeightedCartLineKey(
  sku: Pick<RetailPosSku, 'productId' | 'variantId'>,
  atMs = Date.now(),
): string {
  const v = sku.variantId ?? 'base'
  return `w:${sku.productId}:${v}:${atMs}`
}

export function parseRetailWeightKgInput(raw: string): number | null {
  const t = raw.trim().replace(/\s+/g, '').replace(',', '.')
  if (!t) return null
  const n = Number(t)
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.round(Math.max(0, n) * 1000) / 1000
}

export function retailPayableForWeightLine(pricePerKg: number, weightKg: number): number {
  const w = Math.round(Math.max(0, weightKg) * 1000) / 1000
  return Math.round((Number(pricePerKg) || 0) * w * 100) / 100
}

export function formatRetailWeightKgDisplay(kg: number, locale = 'nl'): string {
  const n = Math.round(Math.max(0, kg) * 1000) / 1000
  return n.toLocaleString(locale, { minimumFractionDigits: 3, maximumFractionDigits: 3 })
}

export function filterRetailWeightSkus(skus: RetailPosSku[], nav: RetailKgNav): RetailPosSku[] {
  return skus
    .filter(
      (s) =>
        retailSkuSoldByWeightKg(s) &&
        s.price > 0 &&
        normalizeRetailKgNav(s.kgNav) === nav,
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'nl'))
}

/** @deprecated gebruik filterRetailWeightSkus(skus, 'groente') */
export function filterRetailFruitSkus(skus: RetailPosSku[]): RetailPosSku[] {
  return filterRetailWeightSkus(skus, 'groente')
}