import { supabase } from '@/lib/supabase'
import { CACHE_TTL, cache, cacheKey } from '@/lib/cache'

/** Verkoopbare eenheid: variant-SKU of legacy product zonder varianten. */
export type RetailPosSku = {
  lineKey: string
  productId: string
  variantId: string | null
  name: string
  description: string
  price: number
  image_url: string
  article_number: string | null
  barcode: string | null
  size_label: string | null
  color_label: string | null
  track_stock: boolean
  stock_quantity: number
  low_stock_threshold: number
  category_id: string | null
  /** Tarief dat de kassa op deze regel rekent. Leeg = tarief van de zaak. */
  vatRate?: number | null
  extraBarcodes?: string[]
  /** Koop X, Y gratis. Null = geen promo. */
  promoBuy?: number | null
  promoFree?: number | null
  promoFrom?: string | null
  promoUntil?: string | null
  promoPartnerId?: string | null
  /** kg = gewicht in kassa (Groente / Vis). */
  saleUnit?: 'stuk' | 'doos' | 'bak' | 'pallet' | 'kg'
  /** Kassa-knop groente / vis (kg) of diepvries (verpakking). */
  kgNav?: 'groente' | 'vis' | 'diepvries' | 'snacks_diepvries' | null
}

export type RetailCartLine = {
  sku: RetailPosSku
  quantity: number
  lineDiscount?: { kind: 'percent' | 'amount'; value: number } | null
}

const PRODUCT_SELECT =
  'id, name, description, price, image_url, category_id, article_number, barcode, size_label, color_label, track_stock, stock_quantity, low_stock_threshold'
const PRODUCT_SELECT_UNIT = `${PRODUCT_SELECT}, retail_sale_unit`
const PRODUCT_SELECT_KG_NAV = `${PRODUCT_SELECT_UNIT}, retail_kg_nav`
const PRODUCT_SELECT_PROMO = `${PRODUCT_SELECT_KG_NAV}, retail_promo_buy, retail_promo_free, retail_promo_from, retail_promo_until, retail_promo_partner_id`
const PRODUCT_SELECT_PROMO_LEGACY = `${PRODUCT_SELECT_UNIT}, retail_promo_buy, retail_promo_free, retail_promo_from, retail_promo_until, retail_promo_partner_id`

const VARIANT_SELECT =
  'id, product_id, article_number, barcode, size_label, color_label, price_override, track_stock, stock_quantity, low_stock_threshold, is_active, sort_order'

type ProductRow = {
  id: string
  name: string
  description: string | null
  price: number
  image_url: string | null
  category_id: string | null
  article_number: string | null
  barcode: string | null
  size_label: string | null
  color_label: string | null
  track_stock: boolean | null
  stock_quantity: number | null
  low_stock_threshold: number | null
  retail_promo_buy?: number | null
  retail_promo_free?: number | null
  retail_promo_from?: string | null
  retail_promo_until?: string | null
  retail_promo_partner_id?: string | null
  retail_sale_unit?: string | null
  retail_kg_nav?: string | null
}

function kgNavFromRow(raw: string | null | undefined): RetailPosSku['kgNav'] {
  const v = (raw || '').trim().toLowerCase()
  if (v === 'vis' || v === 'diepvries' || v === 'snacks_diepvries' || v === 'groente')
    return v
  return null
}

function normalizeRetailSaleUnit(raw: string | null | undefined): RetailPosSku['saleUnit'] {
  const u = (raw || '').trim().toLowerCase()
  if (u === 'kg' || u === 'doos' || u === 'bak' || u === 'pallet') return u
  return 'stuk'
}

type VariantRow = {
  id: string
  product_id: string
  article_number: string | null
  barcode: string | null
  size_label: string | null
  color_label: string | null
  price_override: number | null
  track_stock: boolean
  stock_quantity: number
  low_stock_threshold: number
  is_active: boolean
  sort_order: number
}

function promoFields(row: ProductRow): {
  promoBuy: number | null
  promoFree: number | null
  promoFrom: string | null
  promoUntil: string | null
  promoPartnerId: string | null
} {
  const buy = Math.floor(Number(row.retail_promo_buy))
  const free = Math.floor(Number(row.retail_promo_free))
  const active = Number.isFinite(buy) && Number.isFinite(free) && buy >= 1 && free >= 1
  return {
    promoBuy: active ? buy : null,
    promoFree: active ? free : null,
    promoFrom: row.retail_promo_from ? String(row.retail_promo_from).slice(0, 10) : null,
    promoUntil: row.retail_promo_until ? String(row.retail_promo_until).slice(0, 10) : null,
    promoPartnerId: row.retail_promo_partner_id || null,
  }
}

function formatSkuName(base: string, size: string | null, color: string | null): string {
  const parts: string[] = []
  if (size?.trim()) parts.push(size.trim())
  if (color?.trim()) parts.push(color.trim())
  if (parts.length === 0) return base
  return `${base} — ${parts.join('/ ')}`
}

export function buildRetailSkusFromRows(products: ProductRow[], variants: VariantRow[]): RetailPosSku[] {
  const byProduct = new Map<string, VariantRow[]>()
  for (const v of variants) {
    if (!v.is_active) continue
    const list = byProduct.get(v.product_id) ?? []
    list.push(v)
    byProduct.set(v.product_id, list)
  }

  const skus: RetailPosSku[] = []
  for (const p of products) {
    const vars = (byProduct.get(p.id) ?? []).sort((a, b) => a.sort_order - b.sort_order)
    if (vars.length > 0) {
      for (const v of vars) {
        skus.push({
          lineKey: `v:${v.id}`,
          productId: p.id,
          variantId: v.id,
          name: formatSkuName(p.name, v.size_label, v.color_label),
          description: p.description || '',
          price: v.price_override != null ? Number(v.price_override) : Number(p.price) || 0,
          image_url: p.image_url || '',
          article_number: v.article_number?.trim() || null,
          barcode: v.barcode?.trim() || null,
          size_label: v.size_label?.trim() || null,
          color_label: v.color_label?.trim() || null,
          track_stock: !!v.track_stock,
          stock_quantity: Number(v.stock_quantity) || 0,
          low_stock_threshold: Number(v.low_stock_threshold) || 5,
          category_id: p.category_id,
          saleUnit: normalizeRetailSaleUnit(p.retail_sale_unit),
          kgNav: kgNavFromRow(p.retail_kg_nav),
          ...promoFields(p),
        })
      }
    } else {
      skus.push({
        lineKey: `p:${p.id}`,
        productId: p.id,
        variantId: null,
        name: formatSkuName(p.name, p.size_label, p.color_label),
        description: p.description || '',
        price: Number(p.price) || 0,
        image_url: p.image_url || '',
        article_number: p.article_number?.trim() || null,
        barcode: p.barcode?.trim() || null,
        size_label: p.size_label?.trim() || null,
        color_label: p.color_label?.trim() || null,
        track_stock: !!p.track_stock,
        stock_quantity: Number(p.stock_quantity) || 0,
        low_stock_threshold: Number(p.low_stock_threshold) || 5,
        category_id: p.category_id,
        saleUnit: normalizeRetailSaleUnit(p.retail_sale_unit),
        kgNav: kgNavFromRow(p.retail_kg_nav),
        ...promoFields(p),
      })
    }
  }
  return skus
}

async function fetchRetailPosSkusFromDb(tenantSlug: string): Promise<RetailPosSku[]> {
  if (!supabase) return []
  const variantQuery = supabase
    .from('menu_product_variants')
    .select(VARIANT_SELECT)
    .eq('tenant_slug', tenantSlug)
  const [promoRes, varRes] = await Promise.all([
    supabase
      .from('menu_products')
      .select(PRODUCT_SELECT_PROMO)
      .eq('tenant_slug', tenantSlug)
      .eq('is_active', true)
      .order('name'),
    variantQuery,
  ])
  let prodRows: ProductRow[] | null = null
  if (promoRes.error) {
    if (/retail_kg_nav/i.test(promoRes.error.message)) {
      const kgNavPromo = await supabase
        .from('menu_products')
        .select(PRODUCT_SELECT_KG_NAV)
        .eq('tenant_slug', tenantSlug)
        .eq('is_active', true)
        .order('name')
      if (!kgNavPromo.error) {
        prodRows = (kgNavPromo.data || []) as ProductRow[]
      } else {
        const legacyPromo = await supabase
          .from('menu_products')
          .select(PRODUCT_SELECT_PROMO_LEGACY)
          .eq('tenant_slug', tenantSlug)
          .eq('is_active', true)
          .order('name')
        if (!legacyPromo.error) {
          prodRows = (legacyPromo.data || []) as ProductRow[]
        }
      }
    }
    const missingCol =
      prodRows == null &&
      /retail_promo_buy|retail_promo_free|retail_promo_from|retail_promo_until|retail_promo_partner_id|retail_sale_unit/i.test(
        promoRes.error.message,
      )
    if (missingCol) {
      const unitRes = await supabase
        .from('menu_products')
        .select(PRODUCT_SELECT_KG_NAV)
        .eq('tenant_slug', tenantSlug)
        .eq('is_active', true)
        .order('name')
      if (!unitRes.error) {
        prodRows = (unitRes.data || []) as ProductRow[]
      } else if (/retail_kg_nav/i.test(unitRes.error.message)) {
        const unitOnly = await supabase
          .from('menu_products')
          .select(PRODUCT_SELECT_UNIT)
          .eq('tenant_slug', tenantSlug)
          .eq('is_active', true)
          .order('name')
        if (!unitOnly.error) {
          prodRows = (unitOnly.data || []) as ProductRow[]
        } else if (/retail_sale_unit/i.test(unitOnly.error.message)) {
          const baseRes = await supabase
            .from('menu_products')
            .select(PRODUCT_SELECT)
            .eq('tenant_slug', tenantSlug)
            .eq('is_active', true)
            .order('name')
          if (baseRes.error) {
            console.warn('[retail-pos] products:', baseRes.error.message)
            return []
          }
          prodRows = (baseRes.data || []) as ProductRow[]
        } else {
          console.warn('[retail-pos] products:', unitOnly.error.message)
          return []
        }
      } else if (/retail_sale_unit/i.test(unitRes.error.message)) {
        const baseRes = await supabase
          .from('menu_products')
          .select(PRODUCT_SELECT)
          .eq('tenant_slug', tenantSlug)
          .eq('is_active', true)
          .order('name')
        if (baseRes.error) {
          console.warn('[retail-pos] products:', baseRes.error.message)
          return []
        }
        prodRows = (baseRes.data || []) as ProductRow[]
      } else {
        console.warn('[retail-pos] products:', unitRes.error.message)
        return []
      }
    } else if (prodRows == null) {
      console.warn('[retail-pos] products:', promoRes.error.message)
      return []
    }
  } else {
    prodRows = (promoRes.data || []) as ProductRow[]
  }
  if (!prodRows) {
    return []
  }
  if (varRes.error) {
    console.warn('[retail-pos] variants:', varRes.error.message)
  }
  const skus = buildRetailSkusFromRows(prodRows, (varRes.data || []) as VariantRow[])
  const extra = await supabase
    .from('retail_product_barcodes')
    .select('product_id, variant_id, barcode')
    .eq('tenant_slug', tenantSlug)
  if (extra.error) return skus
  for (const row of extra.data ?? []) {
    const code = String(row.barcode || '').trim()
    if (!code) continue
    for (const sku of skus) {
      if (sku.productId !== row.product_id) continue
      if (row.variant_id && sku.variantId !== row.variant_id) continue
      if (!row.variant_id && sku.variantId) continue
      sku.extraBarcodes = [...(sku.extraBarcodes ?? []), code]
    }
  }
  return skus
}

export function invalidateRetailPosSkuCache(tenantSlug: string): void {
  cache.invalidate(cacheKey('retail_pos_skus', tenantSlug))
}

export function peekRetailPosSkusFromCache(tenantSlug: string): RetailPosSku[] | undefined {
  return cache.peek<RetailPosSku[]>(cacheKey('retail_pos_skus', tenantSlug))
}

/** Gecachte catalogus — `fresh`na writes of expliciete reload. */
export async function fetchRetailPosSkus(
  tenantSlug: string,
  options?: { fresh?: boolean },
): Promise<RetailPosSku[]> {
  const key = cacheKey('retail_pos_skus', tenantSlug)
  if (options?.fresh) invalidateRetailPosSkuCache(tenantSlug)
  return cache.getOrFetch(
    key,
    () => fetchRetailPosSkusFromDb(tenantSlug),
    CACHE_TTL.RETAIL_POS_SKUS,
  )
}

/** Varianten van gescande code (UPC-A 12 ↔ EAN-13 met voorloopnul, alleen cijfers). */
export function retailBarcodeLookupCandidates(raw: string): string[] {
  const trimmed = raw.trim()
  if (!trimmed) return []

  const out: string[] = []
  const seen = new Set<string>()
  const push = (s: string) => {
    const t = s.trim()
    if (!t) return
    const key = t.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    out.push(t)
  }

  push(trimmed)

  const digits = trimmed.replace(/\D/g, '')
  if (digits.length > 0) {
    push(digits)
    if (digits.length === 12) push(`0${digits}`)
    if (digits.length === 13 && digits.startsWith('0')) push(digits.slice(1))
  }

  return out
}

function skuMatchesCode(sku: RetailPosSku, lowerCode: string): boolean {
  return (
    (!!sku.barcode && sku.barcode.toLowerCase() === lowerCode) ||
    (!!sku.article_number && sku.article_number.toLowerCase() === lowerCode) ||
    (sku.extraBarcodes ?? []).some((code) => code.toLowerCase() === lowerCode)
  )
}

export function findRetailSkuByCode(skus: RetailPosSku[], code: string): RetailPosSku | null {
  for (const candidate of retailBarcodeLookupCandidates(code)) {
    const lower = candidate.toLowerCase()
    const hit = skus.find((s) => skuMatchesCode(s, lower))
    if (hit) return hit
  }
  return null
}

/** Barcodescan: altijd verse catalogus (product verwijderd in admin mag niet uit cache). */
export async function lookupRetailSkuByBarcodeFresh(
  tenantSlug: string,
  code: string,
): Promise<{ sku: RetailPosSku | null; catalog: RetailPosSku[] }> {
  const catalog = await fetchRetailPosSkus(tenantSlug, { fresh: true })
  const trimmed = code.trim()
  const sku =
    findRetailSkuByCode(catalog, trimmed) ?? resolveRetailSkuLookup(catalog, trimmed)
  return { sku, catalog }
}

/** Zoek op barcode/artikelnr., anders unieke naam-treffer (artikel zoeken). */
export function resolveRetailSkuLookup(skus: RetailPosSku[], raw: string): RetailPosSku | null {
  const hits = searchRetailSkus(skus, raw, 2)
  if (hits.length === 1) return hits[0]
  return null
}

/** Barcode/EAN/artikelnr. exact, anders naam/omschrijving (min. 2 tekens). */
export function searchRetailSkus(
  skus: RetailPosSku[],
  raw: string,
  limit = 24,
): RetailPosSku[] {
  const trimmed = raw.trim()
  if (!trimmed) return []
  const direct = findRetailSkuByCode(skus, trimmed)
  if (direct) return [direct]
  const q = trimmed.toLowerCase()
  if (q.length < 2) return []
  const hits = skus.filter(
    (s) =>
      s.name.toLowerCase().includes(q) ||
      (s.description && s.description.toLowerCase().includes(q)) ||
      (s.article_number && s.article_number.toLowerCase().includes(q)),
  )
  return hits.slice(0, Math.max(1, limit))
}

/** Namen terwijl je typt: al vanaf 1 letter, treffers die zo beginnen eerst. */
export function filterRetailSkusForLiveSearch(
  skus: RetailPosSku[],
  raw: string,
  limit = 200,
): RetailPosSku[] {
  const q = raw.trim().toLowerCase()
  if (q.length < 1) return []
  const hits = skus.filter(
    (s) =>
      s.name.toLowerCase().includes(q) ||
      (s.article_number != null && s.article_number.toLowerCase().includes(q)),
  )
  hits.sort((a, b) => {
    const aStart = a.name.toLowerCase().startsWith(q) ? 0 : 1
    const bStart = b.name.toLowerCase().startsWith(q) ? 0 : 1
    if (aStart !== bStart) return aStart - bStart
    return a.name.localeCompare(b.name, 'nl')
  })
  return hits.slice(0, Math.max(1, limit))
}

export type RetailScanPayload = {
  lookupCode: string
  quantity: number
  size_label: string | null
  color_label: string | null
}

export function parseRetailScanPayload(raw: string): RetailScanPayload {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { lookupCode: '', quantity: 1, size_label: null, color_label: null }
  }

  if (/^VYSION;/i.test(trimmed)) {
    const parts = trimmed.split(';').slice(1)
    const map: Record<string, string> = {}
    for (const p of parts) {
      const eq = p.indexOf('=')
      if (eq < 0) continue
      map[p.slice(0, eq).trim().toLowerCase()] = p.slice(eq + 1).trim()
    }
    const lookupCode = map.bc || map.barcode || map.sku || map.ean || ''
    const qty = Math.max(1, Math.floor(Number(map.qty || map.quantity || '1') || 1))
    return {
      lookupCode: lookupCode || trimmed,
      quantity: qty,
      size_label: map.size || map.maat || map.size_label || null,
      color_label: map.color || map.kleur || map.color_label || null,
    }
  }

  if (trimmed.includes(' | ')) {
    const [code, qtyRaw, size, color] = trimmed.split(' | ').map((s) => s.trim())
    const qty = Math.max(1, Math.floor(Number(qtyRaw) || 1))
    return {
      lookupCode: code || trimmed,
      quantity: qty,
      size_label: size || null,
      color_label: color || null,
    }
  }

  const star = trimmed.match(/^(\d+)\*(.+)$/)
  if (star) {
    return {
      lookupCode: star[2].trim(),
      quantity: Math.max(1, Math.floor(Number(star[1]) || 1)),
      size_label: null,
      color_label: null,
    }
  }

  return { lookupCode: trimmed, quantity: 1, size_label: null, color_label: null }
}

function normLabel(s: string | null | undefined): string {
  return (s || '').trim().toLowerCase()
}

/** Goederenontvangst: barcode eerst, anders maat/kleur binnen zelfde product. */
export function resolveRetailSkuForGoodsReceipt(
  skus: RetailPosSku[],
  payload: RetailScanPayload,
): RetailPosSku | null {
  const byCode = findRetailSkuByCode(skus, payload.lookupCode)
  if (byCode) return byCode

  const sizeN = normLabel(payload.size_label)
  const colorN = normLabel(payload.color_label)
  if (!sizeN && !colorN) return resolveRetailSkuLookup(skus, payload.lookupCode)

  const productHits = skus.filter(
    (s) =>
      (s.barcode && s.barcode.toLowerCase() === payload.lookupCode.toLowerCase()) ||
      (s.article_number && s.article_number.toLowerCase() === payload.lookupCode.toLowerCase()),
  )
  const productIds = new Set(productHits.map((s) => s.productId))

  const variantCandidates = skus.filter((s) => {
    if (s.variantId == null) return false
    if (productIds.size > 0 && !productIds.has(s.productId)) return false
    const okSize = !sizeN || normLabel(s.size_label) === sizeN
    const okColor = !colorN || normLabel(s.color_label) === colorN
    return okSize && okColor
  })
  if (variantCandidates.length === 1) return variantCandidates[0]
  return null
}

export function retailSkuInStock(sku: RetailPosSku, addQty: number): boolean {
  if (!sku.track_stock) return true
  return sku.stock_quantity >= addQty
}

export function patchSkuInList(skus: RetailPosSku[], next: RetailPosSku): RetailPosSku[] {
  return skus.map((s) => (s.lineKey === next.lineKey ? next : s))
}

/** Voorraad na een verkoop: lokale stand meteen omlaag, server schrijft die absolute aantallen later. */
export function planRetailSaleStockWrites(
  catalog: RetailPosSku[],
  lines: RetailCartLine[],
): { catalog: RetailPosSku[]; writes: { sku: RetailPosSku; nextQty: number; delta: number }[] } {
  let nextCatalog = catalog
  const writes: { sku: RetailPosSku; nextQty: number; delta: number }[] = []
  for (const line of lines) {
    if (!line.sku.track_stock || line.quantity <= 0) continue
    const current = nextCatalog.find((s) => s.lineKey === line.sku.lineKey) ?? line.sku
    const nextQty = Math.max(0, current.stock_quantity - line.quantity)
    const next: RetailPosSku = { ...current, stock_quantity: nextQty, track_stock: true }
    nextCatalog = patchSkuInList(nextCatalog, next)
    writes.push({ sku: next, nextQty, delta: nextQty - current.stock_quantity })
  }
  return { catalog: nextCatalog, writes }
}
