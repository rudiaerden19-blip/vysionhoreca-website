import type { RetailPosSku } from '@/lib/retail-pos-catalog'

/** Verpakte diepvries (geen kg) onder lichtblauwe kassa-knop. */
export type RetailPackNav = 'diepvries' | 'snacks_diepvries'

/** Kassa-knoppen boven retail POS. */
export type RetailKassaNav = 'groente' | 'vis' | RetailPackNav

/** Groente / vis: per kg. */
export type RetailKgNav = Exclude<RetailKassaNav, RetailPackNav>

export function normalizeRetailKgNav(raw: string | null | undefined): RetailKgNav {
  const v = (raw || '').trim().toLowerCase()
  return v === 'vis' ? 'vis' : 'groente'
}

export function normalizeRetailKassaNav(raw: string | null | undefined): RetailKassaNav | null {
  const v = (raw || '').trim().toLowerCase()
  if (v === 'vis' || v === 'diepvries' || v === 'snacks_diepvries' || v === 'groente') return v
  return null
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
    .filter((s) => {
      if (!retailSkuSoldByWeightKg(s) || s.price <= 0) return false
      if (nav === 'vis') return s.kgNav === 'vis'
      return (
        s.kgNav !== 'vis' &&
        s.kgNav !== 'diepvries' &&
        s.kgNav !== 'snacks_diepvries'
      )
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'nl'))
}

/** Verpakking onder kassa-knop — geen kg; tik = 1 in mandje. */
export function filterRetailPackNavSkus(
  skus: RetailPosSku[],
  packNav: RetailPackNav,
): RetailPosSku[] {
  return skus
    .filter(
      (s) =>
        !retailSkuSoldByWeightKg(s) && s.kgNav === packNav && s.price > 0,
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'nl'))
}

/** @deprecated gebruik filterRetailPackNavSkus(skus, 'diepvries') */
export function filterRetailDiepvriesSkus(skus: RetailPosSku[]): RetailPosSku[] {
  return filterRetailPackNavSkus(skus, 'diepvries')
}

/** @deprecated gebruik filterRetailWeightSkus(skus, 'groente') */
export function filterRetailFruitSkus(skus: RetailPosSku[]): RetailPosSku[] {
  return filterRetailWeightSkus(skus, 'groente')
}