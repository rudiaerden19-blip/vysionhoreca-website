import { supabase } from './supabase'
import {
  lagoonMenuCategoryDefaultBtwOnSave,
  normalizeLagoonMenuCategoriesForRead,
} from '@/lib/lagoon-vat'
import { cache, CACHE_TTL, cacheKey } from './cache'
import { throwIfSupabaseFetchAborted } from './admin-api-internal'
import { adminDb } from './admin-db-client'
import { authFetch, getCurrentTenantSlug } from './auth-headers'
import {
  clampKassaProductImageZoom,
  type MenuProduct,
} from './admin-api-menu-product-helpers'
import { notifyRetailCatalogChanged } from './retail-catalog-live-sync'
import { invalidateRetailPosSkuCache } from './retail-pos-catalog'

/** Admin-proxy/update kan één rij als object óf als `[rij]`teruggeven (Supabase/PostgREST). */
export function normalizeDbSingleRow<T>(data: unknown): T | null {
  if (data == null) return null
  if (Array.isArray(data)) {
    const first = data[0]
    return first != null ? (first as T) : null
  }
  if (typeof data === 'object') return data as T
  return null
}

/** Voorkom dubbele catalogus-items (oude bug / corrupte IndexedDB-cache). */
export function dedupeCatalogById<T extends { id?: string | null }>(items: T[]): T[] {
  const seen = new Set<string>()
  const out: T[] = []
  for (const item of items) {
    const id = item.id != null ? String(item.id) : null
    if (id == null) {
      out.push(item)
      continue
    }
    if (seen.has(id)) continue
    seen.add(id)
    out.push(item)
  }
  return out
}

// =====================================================
// MENU CATEGORIES & PRODUCTS (catalogus)
// =====================================================
export interface MenuCategory {
  id?: string
  tenant_slug: string
  name: string
  description: string
  icon?: string
  /** Optioneel; kassa/webshop categorietegel — leeg = fallback op eerste productfoto */
  image_url?: string
  sort_order: number
  is_active: boolean
  /** 6/9/12/21 of null = gebruik tenant_settings.btw_percentage */
  default_btw_percentage?: number | null
}

export async function getMenuCategories(tenantSlug: string): Promise<MenuCategory[]> {
  return cache.getOrFetch(
    cacheKey('menu_categories', tenantSlug),
    async () => {
      const { data, error } = await supabase
        .from('menu_categories')
        .select('*')
        .eq('tenant_slug', tenantSlug)
        .order('sort_order')

      if (error) {
        console.error('Error fetching menu categories:', error)
        return []
      }
      return normalizeLagoonMenuCategoriesForRead(tenantSlug, dedupeCatalogById(data || []))
    },
    CACHE_TTL.MENU_CATEGORIES,
  )
}

export function invalidateMenuCategoriesCache(tenantSlug: string): void {
  cache.invalidate(cacheKey('menu_categories', tenantSlug))
}

export async function saveMenuCategory(
  category: MenuCategory,
  opts?: { skipInvalidate?: boolean },
): Promise<MenuCategory | null> {
  /**
   * `menu_categories`heeft forbiddenColumns `id`/`created_at`— blind upsert zonder id match triggert
   * steeds INSERT en verdubbelt categorieën. Bij update: `update`met `{ id, tenant_slug }`; bij nieuw: `insert`.
   */
  const tenantSlug = category.tenant_slug
  const categoryDefaultBtw =
    category.default_btw_percentage !== undefined
      ? lagoonMenuCategoryDefaultBtwOnSave(tenantSlug, category.default_btw_percentage)
      : undefined
  const row = {
    name: category.name,
    description: category.description ?? '',
    ...(category.icon !== undefined && { icon: category.icon }),
    image_url: category.image_url ?? '',
    sort_order: category.sort_order,
    is_active: category.is_active,
    ...(categoryDefaultBtw !== undefined && {
      default_btw_percentage: categoryDefaultBtw,
    }),
  } satisfies Record<string, unknown>

  const r = category.id
    ? await adminDb.update<MenuCategory[]>(
        'menu_categories',
        row,
        { id: category.id, tenant_slug: tenantSlug },
        { tenantSlug, select: '*'},
      )
    : await adminDb.insert<MenuCategory[]>(
        'menu_categories',
        { ...row, tenant_slug: tenantSlug },
        { tenantSlug, select: '*'},
      )

  if (
    !r.ok &&
    /default_btw_percentage|image_url|column .* does not exist|schema cache/i.test(r.error || '')
  ) {
    const rowLegacy = {
      name: category.name,
      description: category.description ?? '',
      ...(category.icon !== undefined && { icon: category.icon }),
      sort_order: category.sort_order,
      is_active: category.is_active,
    } satisfies Record<string, unknown>
    const r2 = category.id
      ? await adminDb.update<MenuCategory[]>(
          'menu_categories',
          rowLegacy,
          { id: category.id, tenant_slug: tenantSlug },
          { tenantSlug, select: '*'},
        )
      : await adminDb.insert<MenuCategory[]>(
          'menu_categories',
          { ...rowLegacy, tenant_slug: tenantSlug },
          { tenantSlug, select: '*'},
        )
    if (!r2.ok) {
      console.error('Error saving menu category:', r2.error)
      return null
    }
    if (!opts?.skipInvalidate) {
      invalidateMenuCategoriesCache(tenantSlug)
    }
    return normalizeDbSingleRow<MenuCategory>(r2.data)
  }

  if (!r.ok) {
    console.error('Error saving menu category:', r.error)
    return null
  }
  if (!opts?.skipInvalidate) {
    invalidateMenuCategoriesCache(tenantSlug)
  }
  return normalizeDbSingleRow<MenuCategory>(r.data)
}

/**
 * Categorieën-pagina: één server-call met alleen UPDATE — geen N × admin-db (rate-limit / timeouts).
 */
export async function bulkSaveMenuCategories(
  tenantSlug: string,
  categoriesInOrder: MenuCategory[],
): Promise<{ ok: boolean; error?: string }> {
  const slug = (tenantSlug || getCurrentTenantSlug() || '').trim()
  if (!slug) return { ok: false, error: 'Niet ingelogd'}

  const deduped = dedupeCatalogById(categoriesInOrder.filter((c) => c.id != null && String(c.id).trim() !== ''))
  const categories = deduped.map((c, index) => ({
    id: String(c.id),
    name: c.name,
    description: c.description ?? '',
    sort_order: index,
    is_active: c.is_active,
    default_btw_percentage: c.default_btw_percentage ?? null,
    image_url: c.image_url ?? '',
  }))

  for (const row of categories) {
    if (!row.id || row.id === 'undefined') {
      return { ok: false, error: 'Categorie mist id — ververs de pagina.'}
    }
  }

  try {
    const res = await authFetch('/api/admin/menu/bulk-save-categories', {
      method: 'POST',
      body: JSON.stringify({ tenantSlug: slug, categories }),
    })
    const ct = (res.headers.get('content-type') || '').toLowerCase()
    if (!ct.includes('application/json')) {
      return {
        ok: false,
        error:
          'Oude pagina uit cache — harde vernieuwen (Ctrl+Shift+R) zodat Opslaan de nieuwe versie gebruikt.',
      }
    }
    let json: { ok?: boolean; error?: string } = {}
    try {
      json = (await res.json()) as { ok?: boolean; error?: string }
    } catch {
      /* ignore */
    }
    if (!res.ok || json.ok !== true) {
      return { ok: false, error: json?.error || `HTTP ${res.status}`}
    }
    invalidateMenuCategoriesCache(slug)
    return { ok: true }
  } catch (e: unknown) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

export async function deleteMenuCategory(id: string, tenantSlug?: string): Promise<boolean> {
  if (!tenantSlug) {
    console.error('deleteMenuCategory: tenantSlug verplicht in Phase 1')
    return false
  }
  const r = await adminDb.delete('menu_categories', { id, tenant_slug: tenantSlug }, { tenantSlug })
  if (!r.ok) {
    console.error('Error deleting menu category:', r.error)
    return false
  }
  invalidateMenuCategoriesCache(tenantSlug)
  return true
}

export async function getMenuProducts(tenantSlug: string, signal?: AbortSignal): Promise<MenuProduct[]> {
  return cache.getOrFetch(
    cacheKey('menu_products', tenantSlug),
    async () => {
      const base = supabase
        .from('menu_products')
        .select('*')
        .eq('tenant_slug', tenantSlug)
        .order('sort_order')
      const { data, error } = signal ? await base.abortSignal(signal) : await base

      if (error) {
        throwIfSupabaseFetchAborted(error)
        console.error('Error fetching menu products:', error)
        return []
      }
      return normalizeMenuProductsFromDb(data)
    },
    CACHE_TTL.MENU_PRODUCTS,
  )
}

/** Voorkomt rare DB/waarden die UI (`fitContain`) onvoorspelbaar maken. */
function normalizeProductImageDisplayMode(raw: unknown): MenuProduct['image_display_mode'] {
  if (raw === undefined || raw === null || raw === '') return null
  const s = String(raw).trim().toLowerCase()
  if (s === 'contain') return 'contain'
  if (s === 'cover') return 'cover'
  return null
}

function normalizeMenuProductsFromDb(rows: MenuProduct[] | null): MenuProduct[] {
  const list = dedupeCatalogById(rows || [])
  return list.map((row) => ({
    ...row,
    kassa_image_zoom: clampKassaProductImageZoom((row as { kassa_image_zoom?: unknown }).kassa_image_zoom),
    image_display_mode: normalizeProductImageDisplayMode(
      (row as { image_display_mode?: unknown }).image_display_mode,
    ),
  }))
}

export async function saveMenuProduct(product: MenuProduct): Promise<{ data: MenuProduct | null; error?: string }> {
  const { is_promo, promo_price, image_display_mode, print_label, kassa_image_zoom, ...baseProduct } = product

  const zoomForDb = kassa_image_zoom === undefined ? undefined : clampKassaProductImageZoom(kassa_image_zoom)

  const wrapOk = (data: unknown): { data: MenuProduct | null; error?: string } => {
    const d = normalizeDbSingleRow<MenuProduct>(data)
    if (!d) return { data: null, error: 'leeg resultaat'}
    cache.invalidate(cacheKey('menu_products', product.tenant_slug))
    invalidateRetailPosSkuCache(product.tenant_slug)
    notifyRetailCatalogChanged(product.tenant_slug)
    return {
      data: {
        ...d,
        kassa_image_zoom: clampKassaProductImageZoom((d as { kassa_image_zoom?: unknown }).kassa_image_zoom),
        image_display_mode: normalizeProductImageDisplayMode(
          (d as { image_display_mode?: unknown }).image_display_mode,
        ),
      },
    }
  }

  const persist = async (opts: {
    includeZoom: boolean
    retailSaleUnit: boolean
    retailUnitQuantity: boolean
    retailKgNav: boolean
    includeRetailPromo: boolean
  }) => {
    const {
      retail_sale_unit,
      retail_unit_quantity,
      retail_kg_nav,
      retail_promo_buy,
      retail_promo_free,
      retail_promo_from,
      retail_promo_until,
      retail_promo_partner_id,
      ...baseWithoutRetailExtras
    } = baseProduct as MenuProduct
    const wantsRetailPromo =
      retail_promo_buy != null ||
      retail_promo_free != null ||
      retail_promo_from != null ||
      retail_promo_until != null ||
      retail_promo_partner_id != null
    const core = {
      ...baseWithoutRetailExtras,
      ...(opts.retailSaleUnit ? { retail_sale_unit } : {}),
      ...(opts.retailUnitQuantity ? { retail_unit_quantity } : {}),
      ...(opts.retailKgNav && retail_sale_unit === 'kg'
        ? { retail_kg_nav: retail_kg_nav === 'vis' ? 'vis' : 'groente' }
        : {}),
      ...(opts.retailKgNav && retail_sale_unit === 'kg'
        ? {}
        : opts.retailKgNav && (retail_kg_nav === 'diepvries' || retail_kg_nav === 'snacks_diepvries')
          ? { retail_kg_nav }
          : opts.retailKgNav && retail_sale_unit !== 'kg' && retail_kg_nav == null
            ? { retail_kg_nav: null }
            : {}),
      ...(opts.includeRetailPromo && wantsRetailPromo
        ? {
            retail_promo_buy,
            retail_promo_free,
            retail_promo_from,
            retail_promo_until,
            retail_promo_partner_id,
          }
        : {}),
    }
    const fullProduct = {
      ...core,
      ...(is_promo !== undefined && { is_promo }),
      ...(promo_price !== undefined && { promo_price }),
      ...(image_display_mode !== undefined && { image_display_mode }),
      ...(print_label !== undefined && { print_label }),
      ...(opts.includeZoom && zoomForDb !== undefined && { kassa_image_zoom: zoomForDb }),
    }
    const tenant = product.tenant_slug
    const payload = fullProduct as unknown as Record<string, unknown>
    return product.id
      ? adminDb.update<MenuProduct[]>(
          'menu_products',
          payload,
          { id: product.id, tenant_slug: tenant },
          { tenantSlug: tenant, select: '*'},
        )
      : adminDb.insert<MenuProduct[]>('menu_products', payload, { tenantSlug: tenant, select: '*'})
  }

  const isMissingRetailPromoColumn = (msg: string) =>
    /retail_promo_buy|retail_promo_free|retail_promo_from|retail_promo_until|retail_promo_partner_id/i.test(
      msg,
    )

  const wantsRetailPromo =
    product.retail_promo_buy != null ||
    product.retail_promo_free != null ||
    product.retail_promo_from != null ||
    product.retail_promo_until != null ||
    product.retail_promo_partner_id != null

  type PersistFlags = Parameters<typeof persist>[0]
  let flags: PersistFlags = {
    includeZoom: true,
    retailSaleUnit: true,
    retailUnitQuantity: true,
    retailKgNav: true,
    includeRetailPromo: true,
  }

  const relaxFlags = (message: string, current: PersistFlags): PersistFlags | null => {
    const m = message.toLowerCase()
    if (current.includeRetailPromo && isMissingRetailPromoColumn(m)) {
      return { ...current, includeRetailPromo: false }
    }
    if (
      current.retailKgNav &&
      /retail_kg_nav/i.test(m) &&
      (/does not exist|column|schema cache/i.test(m) && !/check constraint|violates check/i.test(m))
    ) {
      return { ...current, retailKgNav: false }
    }
    if (current.retailUnitQuantity && /retail_unit_quantity/i.test(m)) {
      return { ...current, retailUnitQuantity: false }
    }
    if (current.retailSaleUnit && /retail_sale_unit/i.test(m)) {
      return { ...current, retailSaleUnit: false, retailKgNav: false }
    }
    if (current.includeZoom && /kassa_image_zoom/i.test(m)) {
      return { ...current, includeZoom: false }
    }
    return null
  }

  let lastError = 'Opslaan mislukt'
  for (let step = 0; step < 10; step++) {
    const r = await persist(flags)
    if (r.ok) return wrapOk(r.data)
    lastError = r.error || lastError
    const next = relaxFlags(r.error || '', flags)
    if (!next) break
    if (flags.includeRetailPromo && !next.includeRetailPromo && wantsRetailPromo) {
      return {
        data: null,
        error:
          'Promotie-kolommen ontbreken nog in Supabase (retail_promo_*). Vraag migratie of laat promotievelden leeg.',
      }
    }
    flags = next
  }

  console.error('Error saving menu product:', lastError)
  return { data: null, error: lastError }
}

/** Product + optioneel optie-koppelingen in één server-request (producten-modal). */
export async function saveMenuProductWithOptionLinks(
  product: MenuProduct,
  options: { syncOptionLinks: boolean; optionIds?: string[] },
): Promise<{ data: MenuProduct | null; error?: string }> {
  const tenantSlug = product.tenant_slug
  if (!tenantSlug) {
    return { data: null, error: 'tenant_slug ontbreekt' }
  }
  try {
    const res = await authFetch('/api/admin/menu/save-product', {
      method: 'POST',
      body: JSON.stringify({
        tenantSlug,
        product,
        optionIds: options.optionIds ?? [],
        syncOptionLinks: options.syncOptionLinks,
      }),
    })
    let json: { product?: MenuProduct; error?: string } | null = null
    try {
      json = await res.json()
    } catch {
      /* ignore */
    }
    if (!res.ok) {
      return { data: null, error: json?.error || `HTTP ${res.status}` }
    }
    const row = json?.product
    if (!row?.id) {
      return { data: null, error: 'leeg resultaat' }
    }
    cache.invalidate(cacheKey('menu_products', tenantSlug))
    invalidateRetailPosSkuCache(tenantSlug)
    notifyRetailCatalogChanged(tenantSlug)
    return {
      data: {
        ...row,
        kassa_image_zoom: clampKassaProductImageZoom((row as { kassa_image_zoom?: unknown }).kassa_image_zoom),
        image_display_mode: normalizeProductImageDisplayMode(
          (row as { image_display_mode?: unknown }).image_display_mode,
        ),
      },
    }
  } catch (e: unknown) {
    return { data: null, error: e instanceof Error ? e.message : String(e) }
  }
}

export async function deleteMenuProduct(id: string, tenantSlug?: string): Promise<boolean> {
  if (!tenantSlug) {
    console.error('deleteMenuProduct: tenantSlug verplicht in Phase 1')
    return false
  }
  const r = await adminDb.delete('menu_products', { id, tenant_slug: tenantSlug }, { tenantSlug })
  if (!r.ok) {
    console.error('Error deleting menu product:', r.error)
    return false
  }
  cache.invalidate(cacheKey('menu_products', tenantSlug))
  invalidateRetailPosSkuCache(tenantSlug)
  notifyRetailCatalogChanged(tenantSlug)
  return true
}
