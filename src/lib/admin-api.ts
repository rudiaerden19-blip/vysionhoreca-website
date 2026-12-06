import { supabase } from './supabase'
import type { SupabaseClient } from '@supabase/supabase-js'
import { cache, CACHE_TTL, cacheKey } from './cache'
import { buildDefaultDeliverySettingsRow } from '@/lib/tenant-defaults'
import bcrypt from 'bcryptjs'
import { throwIfSupabaseFetchAborted, isPublicDemoTenantSlug } from './admin-api-internal'
import { adminDb } from './admin-db-client'
import { promotionExpiresAtEndOfDayIso } from '@/lib/webshop-promotion-discount'
import { tenantSlugQueryVariants } from '@/lib/tenant-slug-variants'
import {
  lagoonTenantSettingsBeforeUpsert,
  normalizeLagoonTenantSettingsForRead,
} from '@/lib/lagoon-vat'

// Belgium calendar / Z-rapport bounds — single implementation in `belgium-date-bounds.ts`
// (light routes import that module directly to avoid pulling in admin-api).
import {
  addDaysToBelgiumYMD,
  getBelgiumDateString,
  getDateBoundsForBelgium,
} from './belgium-date-bounds'

export {
  addDaysToBelgiumYMD,
  getBelgiumDateString,
  getDateBoundsForBelgium,
}

import {
  distributeOrderPaymentForZRaport,
  isActiveTenantOrderStatus,
  isKassaPosOrder,
  isWebshopOrder,
  orderCountsTowardRevenueAndZReport,
  orderPaymentMethodBucket,
  shopMustHideUnpaidOnlineWebshopOrder,
  type Order,
  type OrderItem,
  type OrderPaymentBucket,
} from './admin-api-order-helpers'

export type { Order, OrderItem, OrderPaymentBucket }
export {
  distributeOrderPaymentForZRaport,
  isActiveTenantOrderStatus,
  isKassaPosOrder,
  isWebshopOrder,
  orderCountsTowardRevenueAndZReport,
  orderPaymentMethodBucket,
  shopMustHideUnpaidOnlineWebshopOrder,
}

import {
  clampKassaProductImageZoom,
  compareMenuProductsBySortOrder,
  KASSA_PRODUCT_IMAGE_ZOOM_MAX,
  KASSA_PRODUCT_IMAGE_ZOOM_MIN,
  menuProductSortOrderValue,
  type MenuProduct,
} from './admin-api-menu-product-helpers'

export type { MenuProduct }
export {
  KASSA_PRODUCT_IMAGE_ZOOM_MIN,
  KASSA_PRODUCT_IMAGE_ZOOM_MAX,
  clampKassaProductImageZoom,
  menuProductSortOrderValue,
  compareMenuProductsBySortOrder,
}

export type { ExceptionalClosing } from './admin-api-exceptional-closings'
export {
  isDateInExceptionalClosing,
  getExceptionalClosings,
} from './admin-api-exceptional-closings'
export {
  saveExceptionalClosing,
  deleteExceptionalClosing,
} from './admin-api-exceptional-closings-write'

export type { OpeningHour, ShopStatus } from './admin-api-shop-hours'
export { getOpeningHours, saveOpeningHours, getShopStatus } from './admin-api-shop-hours'

export type { MenuCategory } from './admin-api-menu-catalog'
import {
  dedupeCatalogById,
  invalidateMenuCategoriesCache,
  normalizeDbSingleRow,
  getMenuCategories,
  saveMenuCategory,
  bulkSaveMenuCategories,
  deleteMenuCategory,
  getMenuProducts,
  saveMenuProduct,
  saveMenuProductWithOptionLinks,
  deleteMenuProduct,
} from './admin-api-menu-catalog'

export {
  dedupeCatalogById,
  normalizeDbSingleRow,
  invalidateMenuCategoriesCache,
  getMenuCategories,
  saveMenuCategory,
  bulkSaveMenuCategories,
  deleteMenuCategory,
  getMenuProducts,
  saveMenuProduct,
  saveMenuProductWithOptionLinks,
  deleteMenuProduct,
}

import { fetchAllOrdersInCreatedAtRange } from './admin-api-order-operations'
import {
  aggregateRevenueByFiscalDay,
  fetchRangeUtcForFiscalDays,
  filterOrdersInFiscalMonth,
  getCurrentFiscalReportDate,
  getDashboardFiscalPeriodStats,
  listFiscalDaysEndingAt,
  monthBoundsUtcForYearMonth,
} from './revenue-fiscal-stats'
import {
  businessDayForOrder,
  fetchOpeningHoursForTenant,
  getTenantBusinessDayBounds,
} from './tenant-business-day'

export {
  fetchAllOrdersInCreatedAtRange,
  fetchAllTenantOrdersInCreatedAtRange,
  fetchAllTenantOrdersForDashboard,
  fetchAllOrdersForRapporten,
  getOrders,
  getOrderWithItems,
  updateOrderStatus,
  regenerateZReportForDate,
  resolveShiftReportDate,
  moveFiscalDaySales,
  syncZReportAfterOrder,
  confirmOrder,
  approveWebshopOrder,
  completeWebshopOrder,
  rejectOrder,
} from './admin-api-order-operations'

// =====================================================
// TENANT SETTINGS
// =====================================================
export interface TenantSettings {
  id?: string
  tenant_slug: string
  business_name: string
  tagline?: string  // Korte tekst voor header/footer
  description: string  // Lange tekst voor "Over Ons"
  logo_url: string
  primary_color: string
  secondary_color: string
  email: string
  /** Boekhouder — vooraf ingevuld bij Z-rapport per e-mail */
  accountant_email?: string
  /** Per maand YYYY-MM: { sentAt, to } — maandmail naar boekhouder */
  z_report_month_sent?: Record<string, { sentAt?: string; to?: string }> | null
  phone: string
  address: string
  postal_code?: string
  city?: string
  country?: string
  btw_number?: string  // BTW nummer voor kassabon
  kvk_number?: string  // KvK nummer
  btw_percentage?: number  // BTW percentage (6, 9, 12, 21)
  website?: string
  facebook_url: string
  instagram_url: string
  tiktok_url: string
  website_url: string
  top_seller_1?: string
  top_seller_2?: string
  top_seller_3?: string
  about_image?: string
  cover_image_1?: string
  cover_image_2?: string
  cover_image_3?: string
  /** Foto achtergrond admin-overzicht (Welkom); ImageZoom JSON of URL */
  admin_dashboard_background_image?: string
  // SEO fields
  seo_title?: string
  seo_description?: string
  seo_keywords?: string
  seo_og_image?: string
  // Specialiteiten (3 items op homepage)
  specialty_1_image?: string
  specialty_1_title?: string
  specialty_2_image?: string
  specialty_2_title?: string
  specialty_3_image?: string
  specialty_3_title?: string
  /** Kop boven de specialiteiten op de website. Leeg = standaardvertaling. */
  specialties_heading?: string
  // QR-codes sectie aan/uit
  show_qr_codes?: boolean
  // Personeel/vacature sectie
  hiring_enabled?: boolean
  hiring_title?: string
  hiring_description?: string
  hiring_contact?: string
  // Stripe & Cadeaubonnen
  stripe_secret_key?: string
  stripe_public_key?: string
  stripe_webhook_secret?: string
  gift_cards_enabled?: boolean
  // Promoties aan/uit in shop
  promotions_enabled?: boolean
  // Reserveringen aan/uit
  reservations_enabled?: boolean
  // Betaalmethodes
  payment_methods?: string[]
  // Product afbeelding weergave: 'cover'(vult hele vak) of 'contain'(hele product zichtbaar)
  image_display_mode?: 'cover' |  'contain'
  // Donker thema voor webshop
  dark_mode?: boolean
  /** Welke EU-allergenen-id's actief zijn voor deze zaak (admin producten / kassa); null = app-defaults */
  allergens_config?: string[] | null
  /** Retail-kassa: kerstslee-animatie (pilot / per tenant) */
  retail_kassa_seasonal_sleigh_enabled?: boolean
  /** Medewerkers mogen op de kassa met PIN in-/uitklokken (instelling: Personeel) */
  kassa_staff_clock_enabled?: boolean
  /** Plattegrond op het verkoopscherm — realtime/polls naar floor_plan_* (aanbevolen aan; uit voor zwakkere terminals) */
  kassa_floor_plan_enabled?: boolean
  /** true = horeca-kassa toont Lade open i.p.v. BTW-bon (standaard false) */
  kassa_footer_drawer_button?: boolean
  /** off | choose | dine_in | takeaway — popup 12%/6% bij afrekenen (standaard off) */
  kassa_checkout_vat_mode?: string
  /** true = tabs op naam + op rekening v2 (kassa popup; rapport pas bij betaling) */
  kassa_name_account_v2?: boolean
  /** Max 10 snelteksten (15 tekens) voor kassa-regelopmerking + AZERTY */
  kassa_osk_line_shortcuts?: string[] | null
  /** true = consumptiejetons op kassa (pilot per tenant) */
  kassa_jeton_enabled?: boolean
  kassa_jeton_black_cents?: number
  kassa_jeton_white_cents?: number
  /** Superadmin: «Juiste jetons ontvangen» + succesmodal 2s (default uit) */
  kassa_jeton_quick_success_flow?: boolean
  /** iPad print via LAN naar Windows Print Agent op vaste PC-IP */
  kassa_lan_print_enabled?: boolean
  kassa_lan_print_host?: string | null
  /** Cloud print job queue (pilot, default uit) */
  kassa_cloud_print_enabled?: boolean
  /** Superadmin: geen thermische bon / print-agent voor deze tenant (default uit) */
  kassa_thermal_print_disabled?: boolean
  /** Draft/gele bon: geen buddy-keuken in Print Agent (default uit) */
  kassa_draft_bon_skip_buddy_kitchen?: boolean
  /** true = artikelregels in Z-mail/print/PDF naar boekhouder (standaard true) */
  z_report_send_articles_to_accountant?: boolean
  /** true = zaak vult Z zelf (cash, Bancontact, meenemen 6%, daar eten 21%). Default false. */
  z_report_owner_evening_close?: boolean
  /** Tweede scherm aan kassa (klantscherm). */
  klantscherm_enabled?: boolean
  klantscherm_slideshow_enabled?: boolean
  klantscherm_slideshow_uploads?: { url: string; sort: number }[]
  /** SEPA/EPC bank-QR op klantscherm */
  klantscherm_bank_iban?: string | null
  klantscherm_bank_account_name?: string | null
  /** Beginsaldo handmatig kasboek (optioneel) */
  kasboek_opening_balance?: number
  kasboek_opening_balance_date?: string | null
  /** Rapportages X: begin kas (gedeeld op alle apparaten; voorheen localStorage) */
  report_register_opening_cash?: number
  is_blocked?: boolean
}

export async function getTenantSettings(tenantSlug: string, signal?: AbortSignal): Promise<TenantSettings | null> {
  const fetchTenantSettings = async (): Promise<TenantSettings | null> => {
    const base = supabase
      .from('tenant_settings')
      .select('*')
      .eq('tenant_slug', tenantSlug)
    const q = signal ? base.abortSignal(signal) : base
    const { data, error } = await q.maybeSingle()

    if (error) {
      throwIfSupabaseFetchAborted(error)
      console.error('Error fetching tenant settings:', error)
      return null
    }

    if (data) {
      const fullData = data as TenantSettings & {
        stripe_secret_key?: string
        stripe_webhook_secret?: string
      }
      delete fullData.stripe_secret_key
      delete fullData.stripe_webhook_secret
      return normalizeLagoonTenantSettingsForRead(tenantSlug, fullData) as TenantSettings
    }
    return data
  }

  // Publieke demo: geen in-memory cache — uurlijkse reset moet meteen zichtbaar zijn
  if (isPublicDemoTenantSlug(tenantSlug)) {
    return fetchTenantSettings()
  }

  return cache.getOrFetch(
    cacheKey('tenant_settings', tenantSlug),
    fetchTenantSettings,
    CACHE_TTL.TENANT_SETTINGS
  )
}

/** Slaat EU-allergenen aan/uit per tenant op; invalidates tenant_settings cache. */
export async function saveTenantAllergensConfig(
  tenantSlug: string,
  enabledIds: string[]
): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase
    .from('tenant_settings')
    .update({ allergens_config: enabledIds })
    .eq('tenant_slug', tenantSlug)
    .select('tenant_slug')

  if (error) {
    console.error('saveTenantAllergensConfig:', error.message)
    return { ok: false, error: error.message }
  }
  if (!data || data.length === 0) {
    return {
      ok: false,
      error:
        'Geen tenant_settings bijgewerkt. Voer supabase/tenant_settings_allergens_config.sql uit en controleer of deze tenant een instellingenrij heeft.',
    }
  }

  cache.invalidate(cacheKey('tenant_settings', tenantSlug))
  return { ok: true }
}

/** Zet in-/uitklokken op de kassa aan of uit (module Personeel). */
export async function saveTenantKassaStaffClockEnabled(
  tenantSlug: string,
  enabled: boolean
): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase
    .from('tenant_settings')
    .update({ kassa_staff_clock_enabled: enabled })
    .eq('tenant_slug', tenantSlug)
    .select('tenant_slug')

  if (error) {
    console.error('saveTenantKassaStaffClockEnabled:', error.message)
    return { ok: false, error: error.message }
  }
  if (!data || data.length === 0) {
    return {
      ok: false,
      error:
        'Geen tenant_settings bijgewerkt. Voer supabase/tenant_settings_kassa_staff_clock.sql uit en controleer of deze tenant een instellingenrij heeft.',
    }
  }
  cache.invalidate(cacheKey('tenant_settings', tenantSlug))
  return { ok: true }
}

/** Op rekening v2 (tabs op naam) — pilot per tenant. */
export async function saveTenantKassaNameAccountV2(
  tenantSlug: string,
  enabled: boolean,
): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase
    .from('tenant_settings')
    .update({ kassa_name_account_v2: enabled })
    .eq('tenant_slug', tenantSlug)
    .select('tenant_slug')

  if (error) {
    console.error('saveTenantKassaNameAccountV2:', error.message)
    return { ok: false, error: error.message }
  }
  if (!data || data.length === 0) {
    return {
      ok: false,
      error:
        'Geen tenant_settings bijgewerkt. Voer supabase/kassa_name_account_v2_migration.sql uit.',
    }
  }
  cache.invalidate(cacheKey('tenant_settings', tenantSlug))
  return { ok: true }
}

/** Consumptiejetons (dancing) — pilot per tenant. */
export async function saveTenantKassaJetonEnabled(
  tenantSlug: string,
  enabled: boolean,
): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase
    .from('tenant_settings')
    .update({ kassa_jeton_enabled: enabled })
    .eq('tenant_slug', tenantSlug)
    .select('tenant_slug')

  if (error) {
    console.error('saveTenantKassaJetonEnabled:', error.message)
    return { ok: false, error: error.message }
  }
  if (!data || data.length === 0) {
    return {
      ok: false,
      error:
        'Geen tenant_settings bijgewerkt. Voer supabase/kassa_jeton_migration.sql uit.',
    }
  }
  cache.invalidate(cacheKey('tenant_settings', tenantSlug))
  return { ok: true }
}

/** iPad → LAN Print Agent (pilot per tenant). */
export async function saveTenantKassaLanPrintEnabled(
  tenantSlug: string,
  enabled: boolean,
): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase
    .from('tenant_settings')
    .update({ kassa_lan_print_enabled: enabled })
    .eq('tenant_slug', tenantSlug)
    .select('tenant_slug')

  if (error) {
    console.error('saveTenantKassaLanPrintEnabled:', error.message)
    return { ok: false, error: error.message }
  }
  if (!data || data.length === 0) {
    return {
      ok: false,
      error:
        'Geen tenant_settings bijgewerkt. Voer supabase/kassa_lan_print_migration.sql uit.',
    }
  }
  cache.invalidate(cacheKey('tenant_settings', tenantSlug))
  return { ok: true }
}

/** Horeca-kassa: 10 snelteksten naast toetsenbord (regel-opmerking). Alle tenants zelfde pad; upsert bij ontbrekende rij. */
export async function saveKassaOskLineShortcuts(
  tenantSlug: string,
  shortcuts: string[],
): Promise<{ ok: boolean; error?: string }> {
  const slug = tenantSlug.trim().toLowerCase()
  if (!slug) return { ok: false, error: 'tenant_slug ontbreekt' }

  const { normalizeKassaOskLineShortcuts } = await import('@/lib/kassa-osk-line-shortcuts')
  const payload = normalizeKassaOskLineShortcuts(shortcuts)

  const { data, error } = await supabase
    .from('tenant_settings')
    .update({ kassa_osk_line_shortcuts: payload })
    .eq('tenant_slug', slug)
    .select('tenant_slug')

  if (error) {
    if (/kassa_osk_line_shortcuts|column .* does not exist|schema cache/i.test(error.message)) {
      return {
        ok: false,
        error:
          'Kolom kassa_osk_line_shortcuts ontbreekt. Voer supabase/tenant_settings_kassa_osk_line_shortcuts.sql uit (alle tenants).',
      }
    }
    console.error('saveKassaOskLineShortcuts:', error.message)
    return { ok: false, error: error.message }
  }

  if (data && data.length > 0) {
    cache.invalidate(cacheKey('tenant_settings', slug))
    return { ok: true }
  }

  const upsert = await adminDb.upsert(
    'tenant_settings',
    { tenant_slug: slug, kassa_osk_line_shortcuts: payload },
    { onConflict: 'tenant_slug', tenantSlug: slug },
  )
  if (!upsert.ok) {
    console.error('saveKassaOskLineShortcuts upsert:', upsert.error)
    return { ok: false, error: upsert.error || 'Opslaan mislukt' }
  }

  cache.invalidate(cacheKey('tenant_settings', slug))
  return { ok: true }
}

/** Plattegrond op kassa aan/uit — minder sync als uit (tenant_settings.kassa_floor_plan_enabled). */
export async function saveTenantKassaFloorPlanEnabled(
  tenantSlug: string,
  enabled: boolean
): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase
    .from('tenant_settings')
    .update({ kassa_floor_plan_enabled: enabled })
    .eq('tenant_slug', tenantSlug)
    .select('tenant_slug')

  if (error) {
    console.error('saveTenantKassaFloorPlanEnabled:', error.message)
    return { ok: false, error: error.message }
  }
  if (!data || data.length === 0) {
    return {
      ok: false,
      error:
        'Geen tenant_settings bijgewerkt. Voer supabase/tenant_settings_kassa_floor_plan_enabled.sql uit.',
    }
  }
  cache.invalidate(cacheKey('tenant_settings', tenantSlug))
  return { ok: true }
}

/** Horeca-kassa: Lade open i.p.v. BTW-bon. */
export async function saveTenantKassaFooterDrawerButton(
  tenantSlug: string,
  enabled: boolean
): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase
    .from('tenant_settings')
    .update({ kassa_footer_drawer_button: enabled })
    .eq('tenant_slug', tenantSlug)
    .select('tenant_slug')

  if (error) {
    console.error('saveTenantKassaFooterDrawerButton:', error.message)
    return { ok: false, error: error.message }
  }
  if (!data || data.length === 0) {
    return {
      ok: false,
      error:
        'Geen tenant_settings bijgewerkt. Voer supabase/tenant_settings_kassa_footer_drawer_button.sql uit.',
    }
  }
  cache.invalidate(cacheKey('tenant_settings', tenantSlug))
  return { ok: true }
}

export async function saveTenantSettings(settings: Partial<TenantSettings> & { tenant_slug: string }): Promise<boolean> {
  /** PHASE 1: server-side via /api/admin/db (service-role + audit-log + tenant-verify).
   *  De whitelist in `admin-db-proxy-spec.ts`zorgt dat alleen tenant_settings
   *  geüpsert kan worden, en `forbiddenColumns`strip id/created_at automatisch. */
  const guarded = lagoonTenantSettingsBeforeUpsert(settings)
  const r = await adminDb.upsert('tenant_settings', guarded as Record<string, unknown>, {
    onConflict: 'tenant_slug',
    tenantSlug: settings.tenant_slug,
  })
  if (!r.ok) {
    if (
      'kassa_checkout_vat_mode' in settings &&
      /kassa_checkout_vat_mode|column .* does not exist|schema cache/i.test(r.error || '')
    ) {
      const { kassa_checkout_vat_mode: _ignored, ...rest } = settings
      return saveTenantSettings(rest as Partial<TenantSettings> & { tenant_slug: string })
    }
    if (
      'z_report_send_articles_to_accountant' in settings &&
      /z_report_send_articles_to_accountant|column .* does not exist|schema cache/i.test(r.error || '')
    ) {
      const { z_report_send_articles_to_accountant: _ignored, ...rest } = settings
      return saveTenantSettings(rest as Partial<TenantSettings> & { tenant_slug: string })
    }
    if (
      'z_report_owner_evening_close' in settings &&
      /z_report_owner_evening_close|column .* does not exist|schema cache/i.test(r.error || '')
    ) {
      const { z_report_owner_evening_close: _ignored, ...rest } = settings
      return saveTenantSettings(rest as Partial<TenantSettings> & { tenant_slug: string })
    }
    if (
      'specialties_heading' in settings &&
      /specialties_heading|column .* does not exist|schema cache/i.test(r.error || '')
    ) {
      const { specialties_heading: _ignored, ...rest } = settings
      return saveTenantSettings(rest as Partial<TenantSettings> & { tenant_slug: string })
    }
    console.error('Error saving tenant settings:', r.error)
    return false
  }
  cache.invalidate(cacheKey('tenant_settings', guarded.tenant_slug))
  return true
}

// =====================================================
// DELIVERY SETTINGS
// =====================================================
export interface DeliverySettings {
  id?: string
  tenant_slug: string
  pickup_enabled: boolean
  pickup_time_minutes: number
  delivery_enabled: boolean
  delivery_fee: number
  min_order_amount: number
  delivery_radius_km: number
  delivery_time_minutes: number
  payment_cash: boolean
  payment_card: boolean
  payment_online: boolean
}

export async function getDeliverySettings(tenantSlug: string, signal?: AbortSignal): Promise<DeliverySettings> {
  const fetchDelivery = async (): Promise<DeliverySettings> => {
    const base = supabase
      .from('delivery_settings')
      .select('*')
      .eq('tenant_slug', tenantSlug)
    const q = signal ? base.abortSignal(signal) : base
    const { data, error } = await q.maybeSingle()

    if (error) {
      throwIfSupabaseFetchAborted(error)
      console.error('Error fetching delivery settings:', error)
      return buildDefaultDeliverySettingsRow(tenantSlug)
    }
    if (!data) {
      return buildDefaultDeliverySettingsRow(tenantSlug)
    }
    return data as DeliverySettings
  }

  if (isPublicDemoTenantSlug(tenantSlug)) {
    return fetchDelivery()
  }

  return cache.getOrFetch(
    cacheKey('delivery_settings', tenantSlug),
    fetchDelivery,
    CACHE_TTL.DELIVERY_SETTINGS
  )
}

export async function saveDeliverySettings(settings: DeliverySettings): Promise<boolean> {
  const r = await adminDb.upsert('delivery_settings', settings as unknown as Record<string, unknown>, {
    onConflict: 'tenant_slug',
    tenantSlug: settings.tenant_slug,
  })
  if (!r.ok) {
    console.error('Error saving delivery settings:', r.error)
    return false
  }
  cache.invalidate(cacheKey('delivery_settings', settings.tenant_slug))
  return true
}

// =====================================================
// RESERVATIONS
// =====================================================
export interface Reservation {
  id?: string
  tenant_slug: string
  customer_name: string
  customer_phone: string
  customer_email?: string
  reservation_date: string
  reservation_time: string
  party_size: number
  notes?: string
  status?: string
}

export async function createReservation(reservation: Reservation): Promise<boolean> {
  const { error } = await supabase
    .from('reservations')
    .insert(reservation)
  
  if (error) {
    console.error('Error creating reservation:', error)
    return false
  }
  return true
}

export async function getReservations(tenantSlug: string, date?: string): Promise<Reservation[]> {
  let query = supabase
    .from('reservations')
    .select('*')
    .eq('tenant_slug', tenantSlug)
    .order('reservation_date', { ascending: true })
    .order('reservation_time', { ascending: true })
  
  if (date) {
    query = query.eq('reservation_date', date)
  }
  
  const { data, error } = await query
  
  if (error) {
    console.error('Error fetching reservations:', error)
    return []
  }
  return data || []
}

// =====================================================
// TENANT TEXTS
// =====================================================
export interface TenantTexts {
  hero_title?: string
  hero_subtitle?: string
  about_title?: string
  about_text?: string
  order_button_text?: string
  pickup_label?: string
  delivery_label?: string
  closed_message?: string
  min_order_message?: string
  cart_empty_message?: string
  checkout_button_text?: string
}

export async function getTenantTexts(tenantSlug: string, signal?: AbortSignal): Promise<TenantTexts | null> {
  const base = supabase
    .from('tenant_texts')
    .select('*')
    .eq('tenant_slug', tenantSlug)
  const q = signal ? base.abortSignal(signal) : base
  const { data, error } = await q.maybeSingle()
  
  if (error) {
    throwIfSupabaseFetchAborted(error)
    console.error('Error fetching tenant texts:', error)
    return null
  }
  return data
}

// =====================================================
// PRODUCT OPTIONS
// =====================================================
export interface ProductOptionChoice {
  id?: string
  option_id?: string
  tenant_slug: string
  name: string
  price: number
  sort_order: number
  is_active: boolean
}

export interface ProductOption {
  id?: string
  tenant_slug: string
  name: string
  type: 'single' |  'multiple'
  required: boolean
  sort_order: number
  is_active: boolean
  choices?: ProductOptionChoice[]
}

export async function getProductOptions(tenantSlug: string): Promise<ProductOption[]> {
  const { data: options, error } = await supabase
    .from('product_options')
    .select('*')
    .eq('tenant_slug', tenantSlug)
    .eq('is_active', true)
    .order('sort_order')
  
  if (error) {
    console.error('Error fetching product options:', error)
    return []
  }

  if (!options || options.length === 0) return []

  // OPTIMIZED: Fetch ALL choices in ONE query instead of N queries
  const optionIds = options.map(o => o.id)
  const { data: allChoices } = await supabase
    .from('product_option_choices')
    .select('*')
    .in('option_id', optionIds)
    .eq('is_active', true)
    .order('sort_order')

  // Group choices by option_id
  const choicesByOptionId: Record<string, ProductOptionChoice[]> = {}
  ;(allChoices || []).forEach(choice => {
    if (!choicesByOptionId[choice.option_id]) {
      choicesByOptionId[choice.option_id] = []
    }
    choicesByOptionId[choice.option_id].push(choice)
  })

  // Combine options with their choices
  return options.map(option => ({
    ...option,
    choices: choicesByOptionId[option.id] || []
  }))
}

export async function saveProductOption(option: ProductOption): Promise<ProductOption | null> {
  const { choices = [], tenant_slug } = option
  const row = {
    name: option.name,
    type: option.type,
    required: option.required ?? false,
    sort_order: option.sort_order ?? 0,
    is_active: option.is_active ?? true,
  }

  /** RLS: schrijven via admin-proxy (`/api/admin/db`), zelfde patroon als `saveMenuCategory`. */
  const optRes =
    option.id != null && String(option.id).trim() !== ''
      ? await adminDb.update<ProductOption[]>(
          'product_options',
          row,
          { id: option.id, tenant_slug },
          { tenantSlug: tenant_slug, select: '*'},
        )
      : await adminDb.insert<ProductOption[]>(
          'product_options',
          { ...row, tenant_slug },
          { tenantSlug: tenant_slug, select: '*'},
        )

  if (!optRes.ok) {
    console.error('Error saving product option:', optRes.error)
    return null
  }

  const saved = normalizeDbSingleRow<ProductOption>(optRes.data)
  if (!saved?.id) {
    console.error('Error saving product option: geen rij terug van server')
    return null
  }
  const savedId = saved.id

  const delRes = await adminDb.delete(
    'product_option_choices',
    { option_id: savedId, tenant_slug },
    { tenantSlug: tenant_slug },
  )
  if (!delRes.ok) {
    console.error('Error deleting old option choices:', delRes.error)
    return null
  }

  if (choices.length === 0) {
    return { ...saved, choices: [] }
  }

  const choicePayload = choices.map((choice, index) => ({
    name: choice.name,
    price:
      typeof choice.price === 'number' && Number.isFinite(choice.price) ? choice.price : Number(choice.price) || 0,
    option_id: savedId,
    sort_order: index,
    is_active: true as const,
  }))

  const insRes = await adminDb.insert<ProductOptionChoice[]>(
    'product_option_choices',
    choicePayload,
    { tenantSlug: tenant_slug, select: '*'},
  )
  if (!insRes.ok) {
    console.error('Error saving option choices:', insRes.error)
    return null
  }
  const raw = insRes.data
  const savedChoices = Array.isArray(raw) ? raw : raw != null ? [raw as ProductOptionChoice] : []

  return { ...saved, choices: savedChoices }
}

/** Volgorde van optie-blokken (kassa / webshop) — alleen sort_order bijwerken. */
export async function saveProductOptionSortOrders(
  tenantSlug: string,
  orderedOptionIds: string[],
): Promise<boolean> {
  if (!tenantSlug || orderedOptionIds.length === 0) return true
  const results = await Promise.all(
    orderedOptionIds.map((id, sort_order) =>
      adminDb.update(
        'product_options',
        { sort_order },
        { id, tenant_slug: tenantSlug },
        { tenantSlug },
      ),
    ),
  )
  if (results.some((r) => !r.ok)) {
    console.error('Error saving product option sort order:', results.find((r) => !r.ok)?.error)
    return false
  }
  return true
}

export async function deleteProductOption(id: string, tenantSlug: string): Promise<boolean> {
  if (!tenantSlug) {
    console.error('deleteProductOption: tenantSlug verplicht')
    return false
  }
  const r = await adminDb.delete('product_options', { id, tenant_slug: tenantSlug }, { tenantSlug })
  if (!r.ok) {
    console.error('Error deleting product option:', r.error)
    return false
  }
  return true
}

// =====================================================
// PRODUCT OPTION LINKS (Koppeling producten aan opties)
// =====================================================
export async function getProductOptionLinks(productId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('product_option_links')
    .select('option_id')
    .eq('product_id', productId)
  
  if (error) {
    console.error('Error fetching product option links:', error)
    return []
  }
  return data?.map(d => d.option_id) || []
}

export async function saveProductOptionLinks(productId: string, optionIds: string[], tenantSlug: string): Promise<boolean> {
  const delRes = await adminDb.delete(
    'product_option_links',
    { product_id: productId, tenant_slug: tenantSlug },
    { tenantSlug },
  )
  if (!delRes.ok) {
    console.error('Error deleting product option links:', delRes.error)
    return false
  }

  if (optionIds.length === 0) return true

  const links = optionIds.map((optionId) => ({
    product_id: productId,
    option_id: optionId,
  }))

  const insRes = await adminDb.insert('product_option_links', links, { tenantSlug })

  if (!insRes.ok) {
    console.error('Error saving product option links:', insRes.error)
    return false
  }
  return true
}

// Get all product IDs that have options linked
export async function getProductsWithOptions(tenantSlug: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('product_option_links')
    .select('product_id, product_options!inner(tenant_slug)')
    .eq('product_options.tenant_slug', tenantSlug)
  
  if (error || !data) {
    // Fallback: get all links and filter later
    const { data: allLinks } = await supabase
      .from('product_option_links')
      .select('product_id')
    
    return allLinks ? [...new Set(allLinks.map(l => l.product_id))] : []
  }
  
  return [...new Set(data.map(l => l.product_id))]
}

export async function getOptionsForProduct(productId: string): Promise<ProductOption[]> {
  // Get linked option IDs
  const { data: links, error: linksError } = await supabase
    .from('product_option_links')
    .select('option_id')
    .eq('product_id', productId)
  
  if (linksError || !links || links.length === 0) {
    return []
  }
  
  const optionIds = links.map(l => l.option_id)
  
  // Get the options
  const { data: options, error: optionsError } = await supabase
    .from('product_options')
    .select('*')
    .in('id', optionIds)
    .eq('is_active', true)
    .order('sort_order')
  
  if (optionsError || !options || options.length === 0) {
    return []
  }
  
  // OPTIMIZED: Fetch ALL choices in ONE query instead of N queries
  const { data: allChoices } = await supabase
    .from('product_option_choices')
    .select('*')
    .in('option_id', optionIds)
    .eq('is_active', true)
    .order('sort_order')

  // Group choices by option_id
  const choicesByOptionId: Record<string, ProductOptionChoice[]> = {}
  ;(allChoices || []).forEach(choice => {
    if (!choicesByOptionId[choice.option_id]) {
      choicesByOptionId[choice.option_id] = []
    }
    choicesByOptionId[choice.option_id].push(choice)
  })

  // Combine options with their choices
  return options.map(option => ({
    ...option,
    choices: choicesByOptionId[option.id] || []
  }))
}

/**
 * Alle menu-productopties voor een tenant in één batch (geen extra roundtrip per producttik).
 */
export async function getAllMenuProductOptionsForTenant(
  tenantSlug: string
): Promise<Record<string, ProductOption[]>> {
  const { data: prods, error: prodsError } = await supabase
    .from('menu_products')
    .select('id')
    .eq('tenant_slug', tenantSlug)
    .eq('is_active', true)

  if (prodsError || !prods?.length) return {}

  const productIds = prods.map(p => p.id).filter(Boolean) as string[]
  const result: Record<string, ProductOption[]> = {}
  productIds.forEach(id => {
    result[id] = []
  })

  const { data: links, error: linksError } = await supabase
    .from('product_option_links')
    .select('product_id, option_id')
    .in('product_id', productIds)

  if (linksError || !links?.length) return result

  const optionIds = [...new Set(links.map(l => l.option_id).filter(Boolean))] as string[]
  if (optionIds.length === 0) return result

  const { data: options, error: optionsError } = await supabase
    .from('product_options')
    .select('*')
    .in('id', optionIds)
    .eq('tenant_slug', tenantSlug)
    .eq('is_active', true)
    .order('sort_order')

  if (optionsError || !options?.length) return result

  const activeOptionIds = options.map(o => o.id!).filter(Boolean)
  const { data: allChoices } = await supabase
    .from('product_option_choices')
    .select('*')
    .in('option_id', activeOptionIds)
    .eq('is_active', true)
    .order('sort_order')

  const choicesByOptionId: Record<string, ProductOptionChoice[]> = {}
  ;(allChoices || []).forEach(choice => {
    if (!choicesByOptionId[choice.option_id]) choicesByOptionId[choice.option_id] = []
    choicesByOptionId[choice.option_id].push(choice)
  })

  const optionEntities: ProductOption[] = options.map(option => ({
    ...option,
    choices: choicesByOptionId[option.id!] || [],
  }))
  const optionById = new Map(optionEntities.map(o => [o.id!, o]))

  const linksByProduct: Record<string, { product_id: string; option_id: string }[]> = {}
  for (const l of links) {
    if (!l.product_id || !l.option_id) continue
    if (!linksByProduct[l.product_id]) linksByProduct[l.product_id] = []
    linksByProduct[l.product_id].push(l as { product_id: string; option_id: string })
  }

  for (const pid of productIds) {
    const plinks = linksByProduct[pid]
    if (!plinks) continue
    const opts: ProductOption[] = []
    for (const link of plinks) {
      const o = optionById.get(link.option_id)
      if (o) opts.push(o)
    }
    opts.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    result[pid] = opts
  }
  return result
}

// =====================================================
// QR CODES
// =====================================================
export interface QrCode {
  id?: string
  tenant_slug: string
  name: string
  type: 'menu' |  'table' |  'promo' |  'review'
  target_url: string
  table_number?: number
  scans: number
  is_active: boolean
  created_at?: string
  updated_at?: string
}

export async function getQrCodes(tenantSlug: string): Promise<QrCode[]> {
  const { data, error } = await supabase
    .from('qr_codes')
    .select('*')
    .eq('tenant_slug', tenantSlug)
    .order('created_at', { ascending: false })
  
  if (error) {
    console.error('Error fetching QR codes:', error)
    return []
  }
  return data || []
}

export type SaveQrCodeResult =
  | { ok: true; data: QrCode }
  | { ok: false; error: string }

export async function saveQrCode(qrCode: QrCode): Promise<SaveQrCodeResult> {
  const tenantSlug = qrCode.tenant_slug?.trim()
  if (!tenantSlug) {
    return { ok: false, error: 'Geen tenant' }
  }

  const row = {
    name: qrCode.name,
    type: qrCode.type,
    target_url: qrCode.target_url,
    table_number: qrCode.table_number ?? null,
    is_active: qrCode.is_active ?? true,
  }

  if (qrCode.id) {
    const r = await adminDb.update(
      'qr_codes',
      row,
      { id: qrCode.id, tenant_slug: tenantSlug },
      { tenantSlug, select: '*' },
    )
    if (!r.ok) {
      console.error('Error updating QR code:', r.error)
      return { ok: false, error: r.error || 'Opslaan mislukt' }
    }
    const data = Array.isArray(r.data) ? r.data[0] : r.data
    if (!data) return { ok: false, error: 'Geen data na opslaan' }
    return { ok: true, data: data as QrCode }
  }

  const r = await adminDb.insert(
    'qr_codes',
    { ...row, tenant_slug: tenantSlug, scans: qrCode.scans ?? 0 },
    { tenantSlug, select: '*' },
  )
  if (!r.ok) {
    console.error('Error creating QR code:', r.error)
    return { ok: false, error: r.error || 'Opslaan mislukt' }
  }
  const data = Array.isArray(r.data) ? r.data[0] : r.data
  if (!data) {
    return { ok: true, data: { ...qrCode, tenant_slug: tenantSlug } }
  }
  return { ok: true, data: data as QrCode }
}

export async function deleteQrCode(id: string, tenantSlug?: string): Promise<boolean> {
  const slug = tenantSlug?.trim()
  if (!slug || !id) return false
  const r = await adminDb.delete('qr_codes', { id, tenant_slug: slug }, { tenantSlug: slug })
  if (!r.ok) {
    console.error('Error deleting QR code:', r.error)
    return false
  }
  return true
}

// =====================================================
// PROMOTIONS / DISCOUNT CODES
// =====================================================
export interface Promotion {
  id?: string
  tenant_slug: string
  name: string
  code?: string // Optioneel - niet meer verplicht
  description?: string // Beschrijving van de aanbieding
  image_url?: string // Foto van de aanbieding
  type: 'percentage' |  'fixed' |  'freeItem' |  'fixedPrice'// fixedPrice = vaste prijs voor product
  value: number // Bij fixedPrice = de nieuwe prijs (bijv. 2 voor €2)
  product_id?: string // Gekoppeld product (legacy / eerste van product_ids)
  /** Meerdere menu_products (bv. alle frietmaten). */
  product_ids?: string[]
  product_name?: string // Naam van gekoppeld product (voor weergave)
  free_item_id?: string
  min_order_amount: number
  max_discount?: number
  usage_count: number
  max_usage?: number
  max_usage_per_customer: number
  is_active: boolean
  starts_at?: string
  expires_at?: string
  created_at?: string
  updated_at?: string
}

function normalizePromotionRow(row: Promotion): Promotion {
  const raw = row.product_ids
  let product_ids: string[] | undefined
  if (Array.isArray(raw)) {
    product_ids = raw.map((id) => String(id).trim()).filter(Boolean)
  }
  if (!product_ids?.length && row.product_id) {
    product_ids = [row.product_id]
  }
  return { ...row, product_ids }
}

export async function getPromotions(tenantSlug: string): Promise<Promotion[]> {
  const variants = tenantSlugQueryVariants(tenantSlug)
  const r = await adminDb.select<Promotion[]>('promotions', {
    tenantSlug,
    select: '*',
    in: { tenant_slug: variants },
    order: { column: 'created_at', ascending: false },
  })
  if (!r.ok) {
    console.error('Error fetching promotions:', r.error)
    return []
  }
  const rows = r.data || []
  const byId = new Map<string, Promotion>()
  for (const row of rows) {
    if (row.id) byId.set(row.id, normalizePromotionRow(row))
  }
  return [...byId.values()]
}

// Haal alleen actieve promoties op voor de shop (niet verlopen)
export async function getActivePromotions(tenantSlug: string, signal?: AbortSignal): Promise<Promotion[]> {
  const now = new Date().toISOString()
  const slugVariants = tenantSlugQueryVariants(tenantSlug)
  const base = supabase
    .from('promotions')
    .select('*')
    .in('tenant_slug', slugVariants)
    .eq('is_active', true)
    .or(`expires_at.is.null,expires_at.gt.${now}`)
    .order('created_at', { ascending: false })
  const { data, error } = signal ? await base.abortSignal(signal) : await base
  
  if (error) {
    throwIfSupabaseFetchAborted(error)
    console.error('Error fetching active promotions:', error)
    return []
  }
  return data || []
}

function promotionWritePayload(promotion: Promotion, forInsert: boolean): Record<string, unknown> {
  const productIds = (promotion.product_ids ?? [])
    .map((id) => id?.trim())
    .filter(Boolean) as string[]
  const primaryProductId = productIds[0] ?? promotion.product_id?.trim() ?? null

  const base: Record<string, unknown> = {
    name: promotion.name,
    description: promotion.description || null,
    image_url: promotion.image_url || null,
    code: promotion.code ? promotion.code.toUpperCase() : null,
    type: promotion.type,
    value: promotion.value,
    product_id: primaryProductId,
    product_ids: productIds.length > 0 ? productIds : primaryProductId ? [primaryProductId] : [],
    free_item_id: promotion.free_item_id || null,
    min_order_amount: promotion.min_order_amount ?? 0,
    max_discount: promotion.max_discount ?? null,
    max_usage: promotion.max_usage ?? null,
    max_usage_per_customer: promotion.max_usage_per_customer ?? 1,
    is_active: forInsert ? (promotion.is_active ?? true) : promotion.is_active,
    starts_at: promotion.starts_at ?? null,
    expires_at: promotion.expires_at
      ? promotionExpiresAtEndOfDayIso(String(promotion.expires_at).slice(0, 10))
      : null,
  }
  if (forInsert) {
    base.usage_count = 0
    base.tenant_slug = promotion.tenant_slug
  }
  return base
}

function firstAdminDbRow<T>(data: T | T[] | undefined | null): T | null {
  if (data == null) return null
  return Array.isArray(data) ? data[0] ?? null : data
}

export async function savePromotion(promotion: Promotion): Promise<Promotion | null> {
  const tenantSlug = promotion.tenant_slug
  if (promotion.id) {
    const r = await adminDb.update<Promotion[]>(
      'promotions',
      { ...promotionWritePayload(promotion, false), updated_at: new Date().toISOString() },
      { id: promotion.id, tenant_slug: tenantSlug },
      { tenantSlug, select: '*' },
    )
    if (!r.ok) {
      console.error('Error updating promotion:', r.error)
      return null
    }
    return firstAdminDbRow(r.data)
  }

  const r = await adminDb.insert<Promotion[]>(
    'promotions',
    promotionWritePayload(promotion, true),
    { tenantSlug, select: '*' },
  )
  if (!r.ok) {
    console.error('Error creating promotion:', r.error)
    return null
  }
  return firstAdminDbRow(r.data)
}

export async function togglePromotionActive(
  id: string,
  tenantSlug: string,
  isActive: boolean,
): Promise<boolean> {
  const r = await adminDb.update(
    'promotions',
    { is_active: isActive, updated_at: new Date().toISOString() },
    { id, tenant_slug: tenantSlug },
    { tenantSlug },
  )
  if (!r.ok) {
    console.error('Error toggling promotion:', r.error)
    return false
  }
  return true
}

export async function deletePromotion(id: string, tenantSlug: string): Promise<boolean> {
  const r = await adminDb.delete('promotions', { id, tenant_slug: tenantSlug }, { tenantSlug })
  if (!r.ok) {
    console.error('Error deleting promotion:', r.error)
    return false
  }
  return true
}

// =====================================================
// REVIEWS
// =====================================================
export interface Review {
  id?: string
  tenant_slug: string
  order_id?: string
  customer_name: string
  customer_email?: string
  rating: number
  text?: string
  reply?: string
  replied_at?: string
  is_visible: boolean
  is_verified: boolean
  created_at?: string
  updated_at?: string
}

export async function getReviews(tenantSlug: string): Promise<Review[]> {
  const { data, error } = await supabase
    .from('reviews')
    .select('*')
    .eq('tenant_slug', tenantSlug)
    .order('created_at', { ascending: false })
  
  if (error) {
    console.error('Error fetching reviews:', error)
    return []
  }
  return data || []
}

// Alleen goedgekeurde reviews voor de shop
export async function getVisibleReviews(tenantSlug: string, signal?: AbortSignal): Promise<Review[]> {
  const base = supabase
    .from('reviews')
    .select('*')
    .eq('tenant_slug', tenantSlug)
    .eq('is_visible', true)
    .order('created_at', { ascending: false })
    .limit(10) // Max 10 reviews tonen in shop
  const { data, error } = signal ? await base.abortSignal(signal) : await base
  
  if (error) {
    throwIfSupabaseFetchAborted(error)
    console.error('Error fetching visible reviews:', error)
    return []
  }
  return data || []
}

export async function saveReview(review: Review): Promise<Review | null> {
  if (review.id) {
    // Update existing
    const { data, error } = await supabase
      .from('reviews')
      .update({
        customer_name: review.customer_name,
        customer_email: review.customer_email,
        rating: review.rating,
        text: review.text,
        reply: review.reply,
        replied_at: review.reply ? new Date().toISOString() : null,
        is_visible: review.is_visible,
        is_verified: review.is_verified,
      })
      .eq('id', review.id)
      .select()
      .single()
    
    if (error) {
      console.error('Error updating review:', error)
      return null
    }
    return data
  } else {
    // Create new - standaard NIET zichtbaar, eigenaar moet goedkeuren
    const { data, error } = await supabase
      .from('reviews')
      .insert({
        tenant_slug: review.tenant_slug,
        order_id: review.order_id,
        customer_name: review.customer_name,
        customer_email: review.customer_email,
        rating: review.rating,
        text: review.text,
        is_visible: false, // Moet goedgekeurd worden door eigenaar
        is_verified: false,
      })
      .select()
      .single()
    
    if (error) {
      console.error('Error creating review:', error)
      return null
    }
    return data
  }
}

function adminDbUpdatedRows(data: unknown): unknown[] {
  if (Array.isArray(data)) return data
  return data ? [data] : []
}

export async function replyToReview(id: string, reply: string, tenantSlug: string): Promise<boolean> {
  /** RLS: anon mag reviews niet updaten — schrijven via admin-proxy (service-role). */
  const r = await adminDb.update(
    'reviews',
    { reply, replied_at: new Date().toISOString() },
    { id, tenant_slug: tenantSlug },
    { tenantSlug, select: 'id' },
  )
  if (!r.ok || adminDbUpdatedRows(r.data).length === 0) {
    console.error('Error replying to review:', r.error || 'geen rij bijgewerkt')
    return false
  }
  return true
}

export async function toggleReviewVisible(id: string, isVisible: boolean, tenantSlug: string): Promise<boolean> {
  /** RLS: anon mag reviews niet updaten — goedkeuren/verbergen via admin-proxy. */
  const r = await adminDb.update(
    'reviews',
    { is_visible: isVisible },
    { id, tenant_slug: tenantSlug },
    { tenantSlug, select: 'id,is_visible' },
  )
  if (!r.ok || adminDbUpdatedRows(r.data).length === 0) {
    console.error('Error toggling review visibility:', r.error || 'geen rij bijgewerkt')
    return false
  }
  return true
}

export async function deleteReview(id: string, tenantSlug: string): Promise<boolean> {
  /** RLS: anon mag reviews niet verwijderen — wissen via admin-proxy. */
  const r = await adminDb.delete('reviews', { id, tenant_slug: tenantSlug }, { tenantSlug })
  if (!r.ok) {
    console.error('Error deleting review:', r.error)
    return false
  }
  return true
}

// =====================================================
// SALES STATISTICS
// =====================================================
export interface SalesStats {
  total_orders: number
  total_revenue: number
  average_order: number
  orders_by_status: Record<string, number>
}

export async function getSalesStats(tenantSlug: string, period: 'today' |  'week' |  'month' |  'year'): Promise<SalesStats> {
  const now = new Date()
  const hours = supabase ? await fetchOpeningHoursForTenant(supabase, tenantSlug) : []
  let startUTC: string
  let endUTC: string

  switch (period) {
    case 'today': {
      const fiscal = getCurrentFiscalReportDate(now, hours)
      const bounds = getTenantBusinessDayBounds(fiscal, hours)
      startUTC = bounds.startUTC
      endUTC = bounds.endUTC
      break
    }
    case 'week': {
      const fiscalDays = listFiscalDaysEndingAt(getCurrentFiscalReportDate(now, hours), 7)
      const range = fetchRangeUtcForFiscalDays(fiscalDays, hours)
      startUTC = range.startUTC
      endUTC = range.endUTC
      break
    }
    case 'month': {
      const bounds = monthBoundsUtcForYearMonth(now.getFullYear(), now.getMonth() + 1, undefined, hours)
      startUTC = bounds.startUTC
      endUTC = bounds.endUTC
      break
    }
    case 'year': {
      const y = now.getFullYear()
      const bounds = monthBoundsUtcForYearMonth(y, 12, undefined, hours)
      const jan = getTenantBusinessDayBounds(`${y}-01-01`, hours)
      startUTC = jan.startUTC
      endUTC = bounds.endUTC
      break
    }
  }

  const raw = await fetchAllOrdersInCreatedAtRange(
    supabase,
    tenantSlug,
    startUTC,
    endUTC,
    'total, status, order_type, payment_status, created_at'
  )

  const counted = raw.filter((o) =>
    orderCountsTowardRevenueAndZReport(
      o as Pick<Order, 'order_type' |  'status' |  'payment_status'>
    )
  )

  let data = counted
  if (period === 'today') {
    const fiscal = getCurrentFiscalReportDate(now, hours)
    data = counted.filter(
      (o) => businessDayForOrder(String((o as { created_at?: string }).created_at || ''), hours) === fiscal,
    )
  } else if (period === 'week') {
    const fiscalSet = new Set(listFiscalDaysEndingAt(getCurrentFiscalReportDate(now, hours), 7))
    data = counted.filter((o) => {
      const fd = businessDayForOrder(String((o as { created_at?: string }).created_at || ''), hours)
      return fd && fiscalSet.has(fd)
    })
  } else if (period === 'month') {
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    data = counted.filter((o) => {
      const fd = businessDayForOrder(String((o as { created_at?: string }).created_at || ''), hours)
      return fd?.startsWith(ym)
    })
  } else {
    const y = String(now.getFullYear())
    data = counted.filter((o) => {
      const fd = businessDayForOrder(String((o as { created_at?: string }).created_at || ''), hours)
      return fd?.startsWith(y)
    })
  }

  const total_orders = data.length
  const total_revenue = data.reduce((sum, o) => sum + (Number(o.total) || 0), 0)
  const average_order = total_orders > 0 ? total_revenue / total_orders : 0
  
  const orders_by_status: Record<string, number> = {}
  data.forEach(o => {
    const st = String(o.status ?? '')
    orders_by_status[st] = (orders_by_status[st] || 0) + 1
  })
  
  return { total_orders, total_revenue, average_order, orders_by_status }
}

export async function getDailyRevenue(tenantSlug: string, days: number = 7): Promise<{ date: string; revenue: number; orders: number }[]> {
  const now = new Date()
  const hours = supabase ? await fetchOpeningHoursForTenant(supabase, tenantSlug) : []
  const fiscalDays = listFiscalDaysEndingAt(getCurrentFiscalReportDate(now, hours), days)
  const { startUTC, endUTC } = fetchRangeUtcForFiscalDays(fiscalDays, hours)

  const raw = await fetchAllOrdersInCreatedAtRange(
    supabase,
    tenantSlug,
    startUTC,
    endUTC,
    'total, created_at, status, order_type, payment_status'
  )

  const byDay = aggregateRevenueByFiscalDay(raw, undefined, hours)

  return fiscalDays.map((date) => {
    const stats = byDay.get(date) ?? { revenue: 0, orders: 0 }
    return { date, revenue: stats.revenue, orders: stats.orders }
  })
}

export async function getTopProducts(tenantSlug: string, period: 'week' |  'month' |  'year'= 'month'): Promise<{ name: string; sales: number; revenue: number }[]> {
  const now = new Date()
  let startDate: Date
  
  switch (period) {
    case 'week':
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
      break
    case 'month':
      startDate = new Date(now.getFullYear(), now.getMonth(), 1)
      break
    case 'year':
      startDate = new Date(now.getFullYear(), 0, 1)
      break
  }
  
  const { data, error } = await supabase
    .from('order_items')
    .select('product_name, quantity, total_price')
    .eq('tenant_slug', tenantSlug)
    .gte('created_at', startDate.toISOString())
  
  if (error || !data) {
    console.error('Error fetching top products:', error)
    return []
  }
  
  // Aggregate by product name
  const productStats: Record<string, { sales: number; revenue: number }> = {}
  
  data.forEach(item => {
    if (!productStats[item.product_name]) {
      productStats[item.product_name] = { sales: 0, revenue: 0 }
    }
    productStats[item.product_name].sales += item.quantity
    productStats[item.product_name].revenue += item.total_price
  })
  
  return Object.entries(productStats)
    .map(([name, stats]) => ({ name, ...stats }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 10)
}

// =====================================================
// CUSTOMERS
// =====================================================
export interface Customer {
  id?: string
  tenant_slug: string
  email: string
  password_hash?: string
  name: string
  phone?: string
  address?: string
  postal_code?: string
  city?: string
  loyalty_points: number
  total_spent: number
  total_orders: number
  is_active: boolean
  email_verified: boolean
  created_at?: string
  updated_at?: string
  last_login?: string
}

// Secure password hashing with bcrypt
async function hashPassword(password: string): Promise<string> {
  // Use bcrypt with 12 rounds (secure + fast enough)
  return bcrypt.hash(password, 12)
}

// Legacy SHA-256 hash for backward compatibility with old passwords
async function hashPasswordLegacy(password: string): Promise<string> {
  const legacySalt = process.env.PASSWORD_LEGACY_SALT
  if (!legacySalt) {
    console.error('PASSWORD_LEGACY_SALT not configured - legacy password verification will fail')
    throw new Error('Legacy password verification not configured')
  }
  const encoder = new TextEncoder()
  const data = encoder.encode(password + legacySalt)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
}

// Verify password - supports both bcrypt and legacy SHA-256
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  // Bcrypt hashes start with $2a$, $2b$, or $2y$
  if (storedHash.startsWith('$2')) {
    return bcrypt.compare(password, storedHash)
  }
  // Legacy SHA-256 fallback for old passwords
  const legacyHash = await hashPasswordLegacy(password)
  return legacyHash === storedHash
}

// Check if a hash needs to be upgraded from legacy to bcrypt
export function needsHashUpgrade(storedHash: string): boolean {
  return !storedHash.startsWith('$2')
}

export async function registerCustomer(
  tenantSlug: string, 
  email: string, 
  password: string, 
  name: string, 
  phone: string,
  address: string,
  postal_code: string,
  city: string
): Promise<{ success: boolean; customer?: Customer; error?: string; sessionBound?: boolean }> {
  if (typeof window !== 'undefined') {
    const { registerShopCustomerViaApi } = await import('./shop-customer-client')
    return registerShopCustomerViaApi(tenantSlug, {
      email,
      password,
      name,
      phone,
      address,
      postal_code,
      city,
    })
  }

  // Check if email already exists
  const { data: existing } = await supabase
    .from('shop_customers')
    .select('id')
    .eq('tenant_slug', tenantSlug)
    .eq('email', email.toLowerCase())
    .single()
  
  if (existing) {
    return { success: false, error: 'Email is al in gebruik'}
  }
  
  const password_hash = await hashPassword(password)
  
  const { data, error } = await supabase
    .from('shop_customers')
    .insert({
      tenant_slug: tenantSlug,
      email: email.toLowerCase(),
      password_hash,
      name,
      phone,
      address,
      postal_code,
      city,
    })
    .select()
    .single()
  
  if (error) {
    console.error('Error registering customer:', error)
    return { success: false, error: 'Registratie mislukt'}
  }
  
  return { success: true, customer: data }
}

export async function loginCustomer(
  tenantSlug: string, 
  email: string, 
  password: string
): Promise<{ success: boolean; customer?: Customer; error?: string; sessionBound?: boolean }> {
  if (typeof window !== 'undefined') {
    const { loginShopCustomerViaApi } = await import('./shop-customer-client')
    return loginShopCustomerViaApi(tenantSlug, email, password)
  }

  // First, find the customer by email
  const { data, error } = await supabase
    .from('shop_customers')
    .select('*')
    .eq('tenant_slug', tenantSlug)
    .eq('email', email.toLowerCase())
    .single()
  
  if (error || !data) {
    return { success: false, error: 'Onjuiste email of wachtwoord'}
  }
  
  // Verify password using the new secure method (supports both bcrypt and legacy)
  const isValid = await verifyPassword(password, data.password_hash)
  
  if (!isValid) {
    return { success: false, error: 'Onjuiste email of wachtwoord'}
  }
  
  // Auto-upgrade legacy passwords to bcrypt
  if (needsHashUpgrade(data.password_hash)) {
    const newHash = await hashPassword(password)
    await supabase
      .from('shop_customers')
      .update({ password_hash: newHash })
      .eq('id', data.id)
  }
  
  // Update last login
  await supabase
    .from('shop_customers')
    .update({ last_login: new Date().toISOString() })
    .eq('id', data.id)
  
  return { success: true, customer: data }
}

export async function getCustomer(customerId: string, tenantSlug?: string): Promise<Customer | null> {
  if (typeof window !== 'undefined' && tenantSlug) {
    const { fetchShopCustomerMe } = await import('./shop-customer-client')
    return fetchShopCustomerMe(tenantSlug)
  }

  const { data, error } = await supabase
    .from('shop_customers')
    .select('*')
    .eq('id', customerId)
    .single()
  
  if (error) return null
  return data
}

export async function updateCustomer(
  customerId: string,
  updates: Partial<Customer>,
  tenantSlug?: string,
): Promise<boolean> {
  if (typeof window !== 'undefined' && tenantSlug) {
    const { patchShopCustomerMe } = await import('./shop-customer-client')
    return patchShopCustomerMe(tenantSlug, updates)
  }

  const { error } = await supabase
    .from('shop_customers')
    .update(updates)
    .eq('id', customerId)
  
  return !error
}

export async function getCustomerOrders(tenantSlug: string, customerEmail: string): Promise<Order[]> {
  if (typeof window !== 'undefined') {
    const { fetchShopCustomerOrders } = await import('./shop-customer-client')
    return fetchShopCustomerOrders(tenantSlug)
  }

  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('tenant_slug', tenantSlug)
    .eq('customer_email', customerEmail)
    .order('created_at', { ascending: false })
    .limit(50)
  
  if (error) return []
  return data || []
}

export async function addLoyaltyPoints(
  tenantSlug: string,
  customerId: string,
  points: number,
  orderTotal: number,
): Promise<boolean> {
  const lookup = await adminDb.select<{
    loyalty_points: number
    total_spent: number
    total_orders: number
  }>('shop_customers', {
    tenantSlug,
    select: 'loyalty_points,total_spent,total_orders',
    match: { id: customerId },
    single: 'maybe',
  })

  if (!lookup.ok || !lookup.data) return false
  const customer = lookup.data

  const updated = await adminDb.update(
    'shop_customers',
    {
      loyalty_points: customer.loyalty_points + points,
      total_spent: customer.total_spent + orderTotal,
      total_orders: customer.total_orders + 1,
    },
    { id: customerId, tenant_slug: tenantSlug },
    { tenantSlug },
  )

  return updated.ok
}

// =====================================================
// LOYALTY REWARDS
// =====================================================
export interface LoyaltyReward {
  id?: string
  tenant_slug: string
  name: string
  description?: string
  points_required: number
  reward_type: 'free_item' |  'discount_fixed' |  'discount_percentage'
  reward_value?: number
  is_active: boolean
  sort_order?: number
  created_at?: string
}

export async function getLoyaltyRewards(tenantSlug: string): Promise<LoyaltyReward[]> {
  const { data, error } = await supabase
    .from('loyalty_rewards')
    .select('*')
    .eq('tenant_slug', tenantSlug)
    .order('points_required', { ascending: true })
  
  if (error) return []
  return data || []
}

export async function saveLoyaltyReward(reward: LoyaltyReward): Promise<boolean> {
  if (reward.id) {
    const { error } = await supabase
      .from('loyalty_rewards')
      .update(reward)
      .eq('id', reward.id)
    return !error
  } else {
    const { error } = await supabase
      .from('loyalty_rewards')
      .insert(reward)
    return !error
  }
}

export async function deleteLoyaltyReward(rewardId: string): Promise<boolean> {
  const { error } = await supabase
    .from('loyalty_rewards')
    .delete()
    .eq('id', rewardId)
  return !error
}

// GDPR: Verwijder klant account en alle data
export async function deleteCustomerAccount(customerId: string, tenantSlug: string): Promise<boolean> {
  if (typeof window !== 'undefined') {
    const { deleteShopCustomerViaApi } = await import('./shop-customer-client')
    return deleteShopCustomerViaApi(tenantSlug)
  }

  if (!supabase) return false
  
  // 1. Verwijder loyalty redemptions
  await supabase
    .from('loyalty_redemptions')
    .delete()
    .eq('customer_id', customerId)
  
  // 2. Anonimiseer orders (verwijderen kan niet - financiële administratie)
  await supabase
    .from('orders')
    .update({
      customer_name: 'Verwijderd',
      customer_phone: null,
      customer_email: null,
      customer_address: null,
      delivery_address: null,
      delivery_notes: null,
      customer_notes: null,
    })
    .eq('tenant_slug', tenantSlug)
    .eq('customer_email', (await supabase.from('shop_customers').select('email').eq('id', customerId).single()).data?.email)
  
  // 3. Verwijder klant account
  const { error } = await supabase
    .from('shop_customers')
    .delete()
    .eq('id', customerId)
  
  if (error) {
    console.error('Error deleting customer:', error)
    return false
  }
  
  return true
}

export async function redeemReward(customerId: string, rewardId: string, pointsUsed: number, tenantSlug: string): Promise<boolean> {
  if (typeof window !== 'undefined') {
    const { redeemShopRewardViaApi } = await import('./shop-customer-client')
    return redeemShopRewardViaApi(tenantSlug, rewardId, pointsUsed)
  }

  // Deduct points from customer
  const { data: customer } = await supabase
    .from('shop_customers')
    .select('loyalty_points')
    .eq('id', customerId)
    .single()
  
  if (!customer || customer.loyalty_points < pointsUsed) return false
  
  // Update customer points
  const { error: updateError } = await supabase
    .from('shop_customers')
    .update({ loyalty_points: customer.loyalty_points - pointsUsed })
    .eq('id', customerId)
  
  if (updateError) return false
  
  // Record redemption
  const { error: redemptionError } = await supabase
    .from('loyalty_redemptions')
    .insert({
      tenant_slug: tenantSlug,
      customer_id: customerId,
      reward_id: rewardId,
      points_used: pointsUsed,
    })
  
  return !redemptionError
}

// =====================================================
// BUSINESS ANALYSIS - DAILY SALES (Handmatige kassa omzet)
// =====================================================
export interface DailySales {
  id?: string
  tenant_slug: string
  date: string
  cash_revenue: number
  card_revenue: number
  total_revenue: number
  order_count: number
  notes?: string
  created_at?: string
  updated_at?: string
}

export async function getOwnerCloseByDateForMonth(
  tenantSlug: string,
  year: number,
  month: number,
): Promise<Map<string, number>> {
  const { ownerCloseDayTotal, ownerCloseFromSaved, zReportOwnerEveningCloseEnabled } = await import(
    '@/lib/z-report-owner-close'
  )
  const settings = await getTenantSettings(tenantSlug)
  if (!zReportOwnerEveningCloseEnabled(settings?.z_report_owner_evening_close)) {
    return new Map()
  }
  const startDate = `${year}-${String(month).padStart(2, '0')}-01`
  const lastDay = new Date(year, month, 0).getDate()
  const endDate = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
  const r = await adminDb.select<
    Array<{
      report_date: string
      owner_cash?: number | null
      owner_card?: number | null
      owner_takeaway_incl?: number | null
      owner_dinein_incl?: number | null
      owner_dinein_drinks_incl?: number | null
    }>
  >('z_reports', {
    tenantSlug,
    select:
      'report_date, owner_cash, owner_card, owner_takeaway_incl, owner_dinein_incl, owner_dinein_drinks_incl',
    gte: { report_date: startDate },
    lte: { report_date: endDate },
  })
  const out = new Map<string, number>()
  if (!r.ok || !r.data) return out
  for (const row of r.data) {
    if (!ownerCloseFromSaved(row)) continue
    out.set(String(row.report_date), ownerCloseDayTotal(row))
  }
  return out
}

export async function getDailySales(tenantSlug: string, year: number, month: number): Promise<DailySales[]> {
  const startDate = `${year}-${String(month).padStart(2, '0')}-01`
  const lastDay = new Date(year, month, 0).getDate()
  const endDate = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

  const r = await adminDb.select<DailySales[]>('daily_sales', {
    tenantSlug,
    select: '*',
    gte: { date: startDate },
    lte: { date: endDate },
    order: { column: 'date', ascending: true },
  })
  if (!r.ok) {
    console.error('Error fetching daily sales:', r.error)
    return []
  }
  return r.data || []
}

export async function saveDailySales(sales: DailySales): Promise<boolean> {
  const totalRevenue = (sales.cash_revenue || 0) + (sales.card_revenue || 0)
  const record: Record<string, unknown> = {
    tenant_slug: sales.tenant_slug,
    date: sales.date,
    cash_revenue: sales.cash_revenue || 0,
    card_revenue: sales.card_revenue || 0,
    total_revenue: totalRevenue,
    order_count: sales.order_count || 0,
    notes: sales.notes || null,
    updated_at: new Date().toISOString(),
  }
  // We laten 'id'weg zodat de proxy 'm strip via forbiddenColumns; upsert
  // gebruikt onConflict op (tenant_slug, date) om de juiste rij te raken.

  const r = await adminDb.upsert('daily_sales', record, {
    tenantSlug: sales.tenant_slug,
    onConflict: 'tenant_slug,date',
    select: '*',
  })
  if (!r.ok) {
    console.error('Error saving daily sales:', r.error)
    alert(`Fout bij opslaan: ${r.error}`)
    return false
  }
  return true
}

export async function deleteDailySales(id: string, tenantSlug: string): Promise<boolean> {
  const r = await adminDb.delete('daily_sales', { id, tenant_slug: tenantSlug }, { tenantSlug })
  if (!r.ok) {
    console.error('Error deleting daily sales:', r.error)
    return false
  }
  return true
}

// =====================================================
// BUSINESS ANALYSIS - FIXED COSTS (Vaste kosten)
// =====================================================
export type FixedCostCategory = 
  | 'RENT' 
  | 'PERSONNEL' 
  | 'ELECTRICITY' 
  | 'GAS' 
  | 'WATER' 
  | 'INSURANCE' 
  | 'LEASING' 
  | 'LOAN' 
  | 'SUBSCRIPTIONS' 
  | 'OTHER'

export const FIXED_COST_CATEGORIES: { id: FixedCostCategory; label: string; icon: string }[] = [
  { id: 'RENT', label: 'Huur', icon: ''},
  { id: 'PERSONNEL', label: 'Personeel', icon: ''},
  { id: 'ELECTRICITY', label: 'Elektriciteit', icon: ''},
  { id: 'GAS', label: 'Gas', icon: ''},
  { id: 'WATER', label: 'Water', icon: ''},
  { id: 'INSURANCE', label: 'Verzekeringen', icon: ''},
  { id: 'LEASING', label: 'Leasing', icon: ''},
  { id: 'LOAN', label: 'Leningen', icon: ''},
  { id: 'SUBSCRIPTIONS', label: 'Abonnementen', icon: ''},
  { id: 'OTHER', label: 'Overige', icon: ''},
]

export interface FixedCost {
  id?: string
  tenant_slug: string
  category: FixedCostCategory
  name: string
  amount: number
  notes?: string
  is_active: boolean
  pdf_url?: string
  created_at?: string
  updated_at?: string
}

export async function getFixedCosts(tenantSlug: string): Promise<FixedCost[]> {
  const r = await adminDb.select<FixedCost[]>('fixed_costs', {
    tenantSlug,
    select: '*',
    order: { column: 'category', ascending: true },
  })
  if (!r.ok) {
    console.error('Error fetching fixed costs:', r.error)
    return []
  }
  return r.data || []
}

export async function saveFixedCost(cost: FixedCost): Promise<FixedCost | null> {
  const payload = {
    category: cost.category,
    name: cost.name,
    amount: cost.amount,
    notes: cost.notes,
    is_active: cost.is_active,
    pdf_url: cost.pdf_url || null,
  }
  if (cost.id) {
    const r = await adminDb.update<FixedCost[]>(
      'fixed_costs',
      { ...payload, updated_at: new Date().toISOString() },
      { id: cost.id, tenant_slug: cost.tenant_slug },
      { tenantSlug: cost.tenant_slug, select: '*'}
    )
    if (!r.ok) {
      console.error('Error updating fixed cost:', r.error)
      return null
    }
    return Array.isArray(r.data) ? r.data[0] || null : (r.data as any) || null
  }
  const r = await adminDb.insert<FixedCost[]>(
    'fixed_costs',
    { ...payload, tenant_slug: cost.tenant_slug, is_active: cost.is_active ?? true },
    { tenantSlug: cost.tenant_slug, select: '*'}
  )
  if (!r.ok) {
    console.error('Error creating fixed cost:', r.error)
    return null
  }
  return Array.isArray(r.data) ? r.data[0] || null : (r.data as any) || null
}

export async function deleteFixedCost(id: string, tenantSlug: string): Promise<boolean> {
  const r = await adminDb.delete('fixed_costs', { id, tenant_slug: tenantSlug }, { tenantSlug })
  if (!r.ok) {
    console.error('Error deleting fixed cost:', r.error)
    return false
  }
  return true
}

// =====================================================
// BUSINESS ANALYSIS - VARIABLE COSTS (Aankopen)
// =====================================================
export type VariableCostCategory = 
  | 'INGREDIENTS' 
  | 'PACKAGING' 
  | 'CLEANING' 
  | 'MAINTENANCE' 
  | 'MARKETING' 
  | 'OTHER'

export const VARIABLE_COST_CATEGORIES: { id: VariableCostCategory; label: string; icon: string }[] = [
  { id: 'INGREDIENTS', label: 'Ingrediënten', icon: ''},
  { id: 'PACKAGING', label: 'Verpakking', icon: ''},
  { id: 'CLEANING', label: 'Schoonmaak', icon: ''},
  { id: 'MAINTENANCE', label: 'Onderhoud', icon: ''},
  { id: 'MARKETING', label: 'Marketing', icon: ''},
  { id: 'OTHER', label: 'Overige', icon: ''},
]

export interface VariableCost {
  id?: string
  tenant_slug: string
  category: VariableCostCategory
  description: string
  supplier?: string
  invoice_number?: string
  amount: number
  date: string
  notes?: string
  pdf_url?: string
  created_at?: string
  updated_at?: string
}

export async function getVariableCosts(tenantSlug: string, year: number, month: number): Promise<VariableCost[]> {
  const startDate = `${year}-${String(month).padStart(2, '0')}-01`
  const lastDay = new Date(year, month, 0).getDate()
  const endDate = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

  const r = await adminDb.select<VariableCost[]>('variable_costs', {
    tenantSlug,
    select: '*',
    gte: { date: startDate },
    lte: { date: endDate },
    order: { column: 'date', ascending: false },
  })
  if (!r.ok) {
    console.error('Error fetching variable costs:', r.error)
    return []
  }
  return r.data || []
}

export async function getAllVariableCosts(tenantSlug: string): Promise<VariableCost[]> {
  const r = await adminDb.select<VariableCost[]>('variable_costs', {
    tenantSlug,
    select: '*',
    order: { column: 'date', ascending: false },
  })
  if (!r.ok) {
    console.error('Error fetching all variable costs:', r.error)
    return []
  }
  return r.data || []
}

export async function saveVariableCost(cost: VariableCost): Promise<VariableCost | null> {
  const payload = {
    category: cost.category,
    description: cost.description,
    supplier: cost.supplier,
    invoice_number: cost.invoice_number,
    amount: cost.amount,
    date: cost.date,
    notes: cost.notes,
    pdf_url: cost.pdf_url || null,
  }
  if (cost.id) {
    const r = await adminDb.update<VariableCost[]>(
      'variable_costs',
      { ...payload, updated_at: new Date().toISOString() },
      { id: cost.id, tenant_slug: cost.tenant_slug },
      { tenantSlug: cost.tenant_slug, select: '*'}
    )
    if (!r.ok) {
      console.error('Error updating variable cost:', r.error)
      return null
    }
    return Array.isArray(r.data) ? r.data[0] || null : (r.data as any) || null
  }
  const r = await adminDb.insert<VariableCost[]>(
    'variable_costs',
    { ...payload, tenant_slug: cost.tenant_slug },
    { tenantSlug: cost.tenant_slug, select: '*'}
  )
  if (!r.ok) {
    console.error('Error creating variable cost:', r.error)
    return null
  }
  return Array.isArray(r.data) ? r.data[0] || null : (r.data as any) || null
}

export async function deleteVariableCost(id: string, tenantSlug: string): Promise<boolean> {
  const r = await adminDb.delete('variable_costs', { id, tenant_slug: tenantSlug }, { tenantSlug })
  if (!r.ok) {
    console.error('Error deleting variable cost:', r.error)
    return false
  }
  return true
}

// =====================================================
// BUSINESS ANALYSIS - BUSINESS TARGETS (Doelen)
// =====================================================
export interface BusinessTargets {
  id?: string
  tenant_slug: string
  target_profit_margin: number
  minimum_profit_margin: number
  max_personnel_percent: number
  max_ingredient_percent: number
  target_average_ticket: number
  created_at?: string
  updated_at?: string
}

export async function getBusinessTargets(tenantSlug: string): Promise<BusinessTargets> {
  const r = await adminDb.select<BusinessTargets>('business_targets', {
    tenantSlug,
    select: '*',
    single: 'maybe',
  })
  if (!r.ok || !r.data) {
    return {
      tenant_slug: tenantSlug,
      target_profit_margin: 25,
      minimum_profit_margin: 15,
      max_personnel_percent: 30,
      max_ingredient_percent: 35,
      target_average_ticket: 15,
    }
  }
  return r.data as BusinessTargets
}

export async function saveBusinessTargets(targets: BusinessTargets): Promise<boolean> {
  const r = await adminDb.upsert('business_targets', {
    ...targets,
    updated_at: new Date().toISOString(),
  }, { tenantSlug: targets.tenant_slug, onConflict: 'tenant_slug'})
  if (!r.ok) {
    console.error('Error saving business targets:', r.error)
    return false
  }
  return true
}

// =====================================================
// BUSINESS ANALYSIS - MONTHLY REPORT CALCULATION
// =====================================================
export interface MonthlyReport {
  // Revenue
  onlineRevenue: number
  kassaRevenue: number
  totalRevenue: number
  
  // Orders
  onlineOrders: number
  kassaOrders: number
  totalOrders: number
  averageTicket: number
  
  // Costs
  totalFixedCosts: number
  totalVariableCosts: number
  totalCosts: number
  
  // Cost breakdown
  fixedCostBreakdown: { category: FixedCostCategory; amount: number }[]
  variableCostBreakdown: { category: VariableCostCategory; amount: number }[]
  
  // Profit
  grossProfit: number
  netProfit: number
  profitMargin: number
  
  // Health
  healthStatus: 'EXCELLENT' |  'GOOD' |  'WARNING' |  'CRITICAL'
  recommendations: string[]
}

export async function calculateMonthlyReport(
  tenantSlug: string, 
  year: number, 
  month: number
): Promise<MonthlyReport> {
  const hours = supabase ? await fetchOpeningHoursForTenant(supabase, tenantSlug) : []
  const { startUTC, endUTC, yearMonth } = monthBoundsUtcForYearMonth(year, month, undefined, hours)

  const ordersDataRaw = await fetchAllOrdersInCreatedAtRange(
    supabase,
    tenantSlug,
    startUTC,
    endUTC,
    'total, status, payment_method, payment_split_cash, payment_split_card, order_type, payment_status, created_at'
  )

  const ordersData = filterOrdersInFiscalMonth(ordersDataRaw, yearMonth)

  const onlineOrderRows = ordersData.filter((o) => isWebshopOrder(o))
  const kassaOrderRows = ordersData.filter((o) => isKassaPosOrder(o))

  const onlineRevenue = onlineOrderRows.reduce((sum, o) => sum + (Number(o.total) || 0), 0)
  const onlineOrders = onlineOrderRows.length

  /** Fiscale werkdag → POS (zelfde als Z-rapport; geen dubbeltelling met daily_sales). */
  const kassaOrderRevenueByFiscalDay = new Map<string, number>()
  const kassaOrderCountByFiscalDay = new Map<string, number>()
  for (const o of kassaOrderRows) {
    const fiscal = businessDayForOrder(String(o.created_at || ''), hours)
    if (!fiscal) continue
    const total = Number(o.total) || 0
    kassaOrderRevenueByFiscalDay.set(fiscal, (kassaOrderRevenueByFiscalDay.get(fiscal) ?? 0) + total)
    kassaOrderCountByFiscalDay.set(fiscal, (kassaOrderCountByFiscalDay.get(fiscal) ?? 0) + 1)
  }

  const dailySales = await getDailySales(tenantSlug, year, month)
  const ownerByDate = await getOwnerCloseByDateForMonth(tenantSlug, year, month)

  let kassaRevenueFromOwner = 0
  let kassaOrdersFromOwner = 0
  for (const [day, total] of ownerByDate) {
    kassaRevenueFromOwner += total
    kassaOrdersFromOwner += 1
    kassaOrderRevenueByFiscalDay.delete(day)
    kassaOrderCountByFiscalDay.delete(day)
  }

  let kassaRevenueFromOrdersKept = 0
  let kassaOrdersFromOrdersKept = 0
  for (const [, rev] of kassaOrderRevenueByFiscalDay) kassaRevenueFromOrdersKept += rev
  for (const [, cnt] of kassaOrderCountByFiscalDay) kassaOrdersFromOrdersKept += cnt

  let kassaRevenueFromManual = 0
  let kassaOrdersFromManual = 0
  for (const d of dailySales) {
    const day = d.date
    if (ownerByDate.has(day)) continue
    const revDay = kassaOrderRevenueByFiscalDay.get(day) ?? 0
    const cntDay = kassaOrderCountByFiscalDay.get(day) ?? 0
    if (revDay > 0 || cntDay > 0) continue
    kassaRevenueFromManual += Number(d.total_revenue) || 0
    kassaOrdersFromManual += Number(d.order_count) || 0
  }

  const kassaRevenue = kassaRevenueFromOrdersKept + kassaRevenueFromManual + kassaRevenueFromOwner
  const kassaOrders = kassaOrdersFromOrdersKept + kassaOrdersFromManual + kassaOrdersFromOwner
  
  // 3. Get fixed costs
  const fixedCosts = await getFixedCosts(tenantSlug)
  const activeFixedCosts = fixedCosts.filter(c => c.is_active)
  const totalFixedCosts = activeFixedCosts.reduce((sum, c) => sum + c.amount, 0)
  
  // Fixed cost breakdown by category
  const fixedCostBreakdown: { category: FixedCostCategory; amount: number }[] = []
  FIXED_COST_CATEGORIES.forEach(cat => {
    const amount = activeFixedCosts
      .filter(c => c.category === cat.id)
      .reduce((sum, c) => sum + c.amount, 0)
    if (amount > 0) {
      fixedCostBreakdown.push({ category: cat.id, amount })
    }
  })
  
  // 4. Get variable costs for this month
  const variableCosts = await getVariableCosts(tenantSlug, year, month)
  const totalVariableCosts = variableCosts.reduce((sum, c) => sum + c.amount, 0)
  
  // Variable cost breakdown by category
  const variableCostBreakdown: { category: VariableCostCategory; amount: number }[] = []
  VARIABLE_COST_CATEGORIES.forEach(cat => {
    const amount = variableCosts
      .filter(c => c.category === cat.id)
      .reduce((sum, c) => sum + c.amount, 0)
    if (amount > 0) {
      variableCostBreakdown.push({ category: cat.id, amount })
    }
  })
  
  // 5. Calculate totals
  const totalRevenue = onlineRevenue + kassaRevenue
  const totalOrders = onlineOrders + kassaOrders
  const totalCosts = totalFixedCosts + totalVariableCosts
  const grossProfit = totalRevenue - totalVariableCosts
  const netProfit = totalRevenue - totalCosts
  const profitMargin = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0
  const averageTicket = totalOrders > 0 ? totalRevenue / totalOrders : 0
  
  // 6. Get business targets
  const targets = await getBusinessTargets(tenantSlug)
  
  // 7. Determine health status
  let healthStatus: 'EXCELLENT' |  'GOOD' |  'WARNING' |  'CRITICAL'
  if (profitMargin >= 35) {
    healthStatus = 'EXCELLENT'
  } else if (profitMargin >= 22) {
    healthStatus = 'GOOD'
  } else if (profitMargin >= 10) {
    healthStatus = 'WARNING'
  } else {
    healthStatus = 'CRITICAL'
  }
  
  // 8. Generate recommendations
  const recommendations: string[] = []
  
  if (totalRevenue === 0) {
    recommendations.push('Geen omzet geregistreerd deze maand')
  } else {
    // Profit check
    if (profitMargin >= targets.target_profit_margin) {
      recommendations.push(`UITSTEKEND! Financieel gezond met ${profitMargin.toFixed(1)}% marge`)
    } else if (profitMargin < targets.minimum_profit_margin) {
      recommendations.push(`KRITIEK: Winstmarge (${profitMargin.toFixed(1)}%) onder minimum (${targets.minimum_profit_margin}%)`)
    }
    
    // Personnel check
    const personnelCost = fixedCostBreakdown.find(c => c.category === 'PERSONNEL')?.amount || 0
    const personnelPercent = (personnelCost / totalRevenue) * 100
    if (personnelPercent > targets.max_personnel_percent) {
      recommendations.push(`PERSONEEL TE DUUR: ${personnelPercent.toFixed(1)}% van omzet (max ${targets.max_personnel_percent}%)`)
      recommendations.push(`→ Bespaar €${(personnelCost - (totalRevenue * targets.max_personnel_percent / 100)).toFixed(2)} op personeel`)
    }
    
    // Ingredients check
    const ingredientsCost = variableCostBreakdown.find(c => c.category === 'INGREDIENTS')?.amount || 0
    const ingredientsPercent = (ingredientsCost / totalRevenue) * 100
    if (ingredientsPercent > targets.max_ingredient_percent) {
      recommendations.push(`INGREDIËNTEN TE DUUR: ${ingredientsPercent.toFixed(1)}% van omzet (max ${targets.max_ingredient_percent}%)`)
      recommendations.push(`→ Bespaar €${(ingredientsCost - (totalRevenue * targets.max_ingredient_percent / 100)).toFixed(2)} op ingrediënten`)
    }
    
    // Rent check (max 10%)
    const rentCost = fixedCostBreakdown.find(c => c.category === 'RENT')?.amount || 0
    const rentPercent = (rentCost / totalRevenue) * 100
    if (rentPercent > 10) {
      recommendations.push(`HUUR TE DUUR: ${rentPercent.toFixed(1)}% van omzet (max 10%)`)
    }
    
    // Energy check (max 8%)
    const energyCost = (fixedCostBreakdown.find(c => c.category === 'ELECTRICITY')?.amount || 0) +
                       (fixedCostBreakdown.find(c => c.category === 'GAS')?.amount || 0)
    const energyPercent = (energyCost / totalRevenue) * 100
    if (energyPercent > 8) {
      recommendations.push(`ENERGIE TE DUUR: ${energyPercent.toFixed(1)}% van omzet (max 8%)`)
    }
    
    // Average ticket check
    if (averageTicket < targets.target_average_ticket) {
      recommendations.push(`GEMIDDELDE BON TE LAAG: €${averageTicket.toFixed(2)} (doel: €${targets.target_average_ticket})`)
      recommendations.push(`→ Tip: Upselling, combo-deals, of prijzen verhogen`)
    }
    
    // Break-even check
    const breakEvenRevenue = totalVariableCosts > 0 
      ? totalFixedCosts / (1 - (totalVariableCosts / totalRevenue))
      : totalFixedCosts
    
    if (totalRevenue >= breakEvenRevenue) {
      recommendations.push(`Break-even bereikt! €${(totalRevenue - breakEvenRevenue).toFixed(2)} boven break-even`)
    } else {
      recommendations.push(`Nog €${(breakEvenRevenue - totalRevenue).toFixed(2)} nodig om break-even te bereiken`)
    }
  }
  
  return {
    onlineRevenue,
    kassaRevenue,
    totalRevenue,
    onlineOrders,
    kassaOrders,
    totalOrders,
    averageTicket,
    totalFixedCosts,
    totalVariableCosts,
    totalCosts,
    fixedCostBreakdown,
    variableCostBreakdown,
    grossProfit,
    netProfit,
    profitMargin,
    healthStatus,
    recommendations,
  }
}

// =====================================================
// STAFF / PERSONEEL
// =====================================================
export type StaffRole = 'ADMIN' |  'MANAGER' |  'EMPLOYEE'
export type ContractType = 'VAST' |  'INTERIM' |  'FLEXI' |  'STUDENT' |  'SEIZOEN' |  'FREELANCE' |  'STAGE'

export const CONTRACT_TYPES: { id: ContractType; label: string }[] = [
  { id: 'VAST', label: 'Vast contract'},
  { id: 'INTERIM', label: 'Interim'},
  { id: 'FLEXI', label: 'Flexi-job'},
  { id: 'STUDENT', label: 'Student'},
  { id: 'SEIZOEN', label: 'Seizoensarbeider'},
  { id: 'FREELANCE', label: 'Freelance'},
  { id: 'STAGE', label: 'Stagiair'},
]

export interface Staff {
  id?: string
  tenant_slug: string
  name: string
  email?: string
  phone?: string
  pin: string
  role: StaffRole
  color: string
  contract_type?: ContractType
  hours_per_week?: number
  hourly_rate?: number
  contract_start?: string
  contract_end?: string
  contract_notes?: string
  // Woon-werk en maaltijdcheques
  commute_distance_km?: number  // Enkele reis in km
  has_meal_vouchers?: boolean   // Heeft recht op maaltijdcheques
  km_rate?: number              // Vergoeding per km (standaard €0.4297)
  is_active: boolean
  created_at?: string
  updated_at?: string
}

export async function getStaff(tenantSlug: string): Promise<Staff[]> {
  const r = await adminDb.select<Staff[]>('staff', {
    tenantSlug,
    select: '*',
    order: { column: 'name', ascending: true },
  })
  if (!r.ok) {
    console.error('Error fetching staff:', r.error)
    return []
  }
  return r.data || []
}

export async function getActiveStaff(tenantSlug: string): Promise<Staff[]> {
  const r = await adminDb.select<Staff[]>('staff', {
    tenantSlug,
    select: '*',
    match: { is_active: true },
    order: { column: 'name', ascending: true },
  })
  if (!r.ok) {
    console.error('Error fetching active staff:', r.error)
    return []
  }
  return r.data || []
}

export async function saveStaff(staff: Staff): Promise<Staff | null> {
  const payload = {
    name: staff.name,
    email: staff.email,
    phone: staff.phone,
    pin: staff.pin,
    role: staff.role,
    color: staff.color,
    contract_type: staff.contract_type,
    hours_per_week: staff.hours_per_week,
    hourly_rate: staff.hourly_rate,
    contract_start: staff.contract_start,
    contract_end: staff.contract_end,
    contract_notes: staff.contract_notes,
    commute_distance_km: staff.commute_distance_km,
    has_meal_vouchers: staff.has_meal_vouchers,
    km_rate: staff.km_rate,
    is_active: staff.is_active,
  }
  if (staff.id) {
    const r = await adminDb.update<Staff[]>(
      'staff',
      { ...payload, updated_at: new Date().toISOString() },
      { id: staff.id, tenant_slug: staff.tenant_slug },
      { tenantSlug: staff.tenant_slug, select: '*'}
    )
    if (!r.ok) {
      console.error('Error updating staff:', r.error)
      return null
    }
    return Array.isArray(r.data) ? r.data[0] || null : (r.data as any) || null
  }
  const r = await adminDb.insert<Staff[]>(
    'staff',
    { ...payload, tenant_slug: staff.tenant_slug, is_active: staff.is_active ?? true },
    { tenantSlug: staff.tenant_slug, select: '*'}
  )
  if (!r.ok) {
    console.error('Error creating staff:', r.error)
    return null
  }
  return Array.isArray(r.data) ? r.data[0] || null : (r.data as any) || null
}

export async function deleteStaff(id: string, tenantSlug: string): Promise<boolean> {
  const r = await adminDb.delete('staff', { id, tenant_slug: tenantSlug }, { tenantSlug })
  if (!r.ok) {
    console.error('Error deleting staff:', r.error)
    return false
  }
  return true
}

export async function verifyStaffPin(tenantSlug: string, pin: string): Promise<Staff | null> {
  // PIN-verificatie hoort eigenlijk server-side te draaien (timing-safe compare,
  // rate-limit). Voor nu via read-proxy zodat anon de staff-tabel niet kan zien.
  const r = await adminDb.select<Staff[]>('staff', {
    tenantSlug,
    select: '*',
    match: { pin, is_active: true },
    single: 'one',
  })
  if (!r.ok) return null
  return (r.data as any) || null
}

// =====================================================
// TIMESHEET ENTRIES / UREN REGISTRATIE
// =====================================================
export type AbsenceType = 
  | 'WORKED'     // Gewerkt
  | 'SICK'       // Ziekte
  | 'VACATION'   // Vakantie
  | 'SHORT_LEAVE'// Kort verzuim
  | 'AUTHORIZED' // Geoorloofd afwezig
  | 'HOLIDAY'    // Feestdag
  | 'MATERNITY'  // Zwangerschapsverlof
  | 'PATERNITY'  // Vaderschapsverlof
  | 'UNPAID'     // Onbetaald verlof
  | 'TRAINING'   // Opleiding
  | 'OTHER'      // Overig

export const ABSENCE_TYPES: { id: AbsenceType; label: string; color: string; icon: string }[] = [
  { id: 'WORKED', label: 'Gewerkt', color: '#22c55e', icon: ''},
  { id: 'SICK', label: 'Ziekte', color: '#ef4444', icon: ''},
  { id: 'VACATION', label: 'Vakantie', color: '#3b82f6', icon: ''},
  { id: 'SHORT_LEAVE', label: 'Kort verzuim', color: '#f97316', icon: ''},
  { id: 'AUTHORIZED', label: 'Geoorloofd afwezig', color: '#8b5cf6', icon: ''},
  { id: 'HOLIDAY', label: 'Feestdag', color: '#06b6d4', icon: ''},
  { id: 'MATERNITY', label: 'Zwangerschapsverlof', color: '#ec4899', icon: ''},
  { id: 'PATERNITY', label: 'Vaderschapsverlof', color: '#0ea5e9', icon: ''},
  { id: 'UNPAID', label: 'Onbetaald verlof', color: '#6b7280', icon: ''},
  { id: 'TRAINING', label: 'Opleiding', color: '#84cc16', icon: ''},
  { id: 'OTHER', label: 'Overig', color: '#a3a3a3', icon: ''},
]

export interface TimesheetEntry {
  id?: string
  tenant_slug: string
  staff_id: string
  date: string
  clock_in?: string
  clock_out?: string
  break_minutes: number
  worked_hours: number
  absence_type: AbsenceType
  absence_hours?: number
  notes?: string
  is_approved: boolean
  approved_by?: string
  approved_at?: string
  created_at?: string
  updated_at?: string
}

export async function getTimesheetEntries(
  tenantSlug: string, 
  staffId: string, 
  year: number, 
  month: number
): Promise<TimesheetEntry[]> {
  const startDate = `${year}-${String(month).padStart(2, '0')}-01`
  const lastDay = new Date(year, month, 0).getDate()
  const endDate = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

  const r = await adminDb.select<TimesheetEntry[]>('timesheet_entries', {
    tenantSlug,
    select: '*',
    match: { staff_id: staffId },
    gte: { date: startDate },
    lte: { date: endDate },
    order: { column: 'date', ascending: true },
  })
  if (!r.ok) {
    console.error('Error fetching timesheet entries:', r.error)
    return []
  }
  return r.data || []
}

export async function getAllTimesheetEntries(
  tenantSlug: string, 
  year: number, 
  month: number
): Promise<TimesheetEntry[]> {
  const startDate = `${year}-${String(month).padStart(2, '0')}-01`
  const endDate = `${year}-${String(month).padStart(2, '0')}-31`

  const r = await adminDb.select<TimesheetEntry[]>('timesheet_entries', {
    tenantSlug,
    select: '*',
    gte: { date: startDate },
    lte: { date: endDate },
    order: { column: 'date', ascending: true },
  })
  if (!r.ok) {
    console.error('Error fetching all timesheet entries:', r.error)
    return []
  }
  return r.data || []
}

export async function saveTimesheetEntry(entry: TimesheetEntry): Promise<TimesheetEntry | null> {
  // Calculate worked hours if clock in/out provided
  let workedHours = entry.worked_hours || 0
  if (entry.clock_in && entry.clock_out && entry.absence_type === 'WORKED') {
    const [inH, inM] = entry.clock_in.split(':').map(Number)
    const [outH, outM] = entry.clock_out.split(':').map(Number)
    const totalMinutes = (outH * 60 + outM) - (inH * 60 + inM) - (entry.break_minutes || 0)
    workedHours = Math.max(0, totalMinutes / 60)
  }
  
  const entryData: Record<string, unknown> = {
    tenant_slug: entry.tenant_slug,
    staff_id: entry.staff_id,
    date: entry.date,
    clock_in: entry.clock_in || null,
    clock_out: entry.clock_out || null,
    break_minutes: entry.break_minutes || 0,
    worked_hours: workedHours,
    absence_type: entry.absence_type,
    absence_hours: entry.absence_type !== 'WORKED'? entry.absence_hours : null,
    notes: entry.notes || null,
    is_approved: entry.is_approved || false,
    approved_by: entry.approved_by || null,
    approved_at: entry.is_approved ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  }
  
  if (entry.id) {
    const r = await adminDb.update<TimesheetEntry[]>(
      'timesheet_entries',
      entryData,
      { id: entry.id, tenant_slug: entry.tenant_slug },
      { tenantSlug: entry.tenant_slug, select: '*'}
    )
    if (!r.ok) {
      console.error('Error updating timesheet entry:', r.error)
      return null
    }
    return Array.isArray(r.data) ? r.data[0] || null : (r.data as any) || null
  }

  const r = await adminDb.insert<TimesheetEntry[]>('timesheet_entries', entryData, {
    tenantSlug: entry.tenant_slug,
    select: '*',
  })
  if (!r.ok) {
    console.error('Error saving timesheet entry:', r.error)
    return null
  }
  return Array.isArray(r.data) ? r.data[0] || null : (r.data as any) || null
}

export async function deleteTimesheetEntry(id: string, tenantSlug: string): Promise<boolean> {
  const r = await adminDb.delete('timesheet_entries', { id, tenant_slug: tenantSlug }, { tenantSlug })
  if (!r.ok) {
    console.error('Error deleting timesheet entry:', r.error)
    return false
  }
  return true
}

export async function approveTimesheetEntries(
  tenantSlug: string, 
  staffId: string, 
  year: number, 
  month: number,
  approvedById: string
): Promise<boolean> {
  // De write-proxy ondersteunt geen gte/lte WHERE; we lezen eerst de IDs op
  // (read-proxy heeft wel gte/lte) en updaten daarna per ID.
  const startDate = `${year}-${String(month).padStart(2, '0')}-01`
  const lastDay = new Date(year, month, 0).getDate()
  const endDate = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

  const idsRes = await adminDb.select<Array<{ id: string }>>('timesheet_entries', {
    tenantSlug,
    select: 'id',
    match: { staff_id: staffId },
    gte: { date: startDate },
    lte: { date: endDate },
  })
  if (!idsRes.ok) {
    console.error('Error fetching timesheet entries to approve:', idsRes.error)
    return false
  }
  const ids = (idsRes.data || []).map((r) => r.id)
  if (ids.length === 0) return true

  const approvedAt = new Date().toISOString()
  const results = await Promise.all(
    ids.map((id) =>
      adminDb.update(
        'timesheet_entries',
        { is_approved: true, approved_by: approvedById, approved_at: approvedAt },
        { id, tenant_slug: tenantSlug },
        { tenantSlug }
      )
    )
  )
  const failed = results.filter((r) => !r.ok)
  if (failed.length > 0) {
    console.error('Error approving timesheet entries:', failed.map((r) => r.error))
    return false
  }
  return true
}

// =====================================================
// MONTHLY TIMESHEETS / MAANDOVERZICHTEN
// =====================================================
export interface MonthlyTimesheet {
  id?: string
  tenant_slug: string
  staff_id: string
  year: number
  month: number
  total_worked_hours: number
  total_sick_hours: number
  total_vacation_hours: number
  total_short_leave_hours: number
  total_authorized_hours: number
  total_holiday_hours: number
  total_maternity_hours: number
  total_paternity_hours: number
  total_unpaid_hours: number
  total_training_hours: number
  total_other_hours: number
  total_paid_hours: number
  contracted_hours: number
  overtime: number
  is_closed: boolean
  closed_at?: string
  closed_by?: string
  exported_at?: string
  created_at?: string
  updated_at?: string
}

export async function getMonthlyTimesheet(
  tenantSlug: string, 
  staffId: string, 
  year: number, 
  month: number
): Promise<MonthlyTimesheet | null> {
  const r = await adminDb.select<MonthlyTimesheet>('monthly_timesheets', {
    tenantSlug,
    select: '*',
    match: { staff_id: staffId, year, month },
    single: 'maybe',
  })
  if (!r.ok) {
    console.error('getMonthlyTimesheet:', r.error)
    return null
  }
  return (r.data as any) || null
}

export async function generateMonthlyTimesheet(
  tenantSlug: string, 
  staffId: string, 
  year: number, 
  month: number
): Promise<MonthlyTimesheet | null> {
  const entries = await getTimesheetEntries(tenantSlug, staffId, year, month)

  const staffRes = await adminDb.select<Array<{ hours_per_week?: number }>>('staff', {
    tenantSlug,
    select: 'hours_per_week',
    match: { id: staffId },
    single: 'maybe',
  })
  const staff = (staffRes.ok ? (staffRes.data as any) : null) as { hours_per_week?: number } | null
  
  // Calculate hours by absence type
  const totals: Record<string, number> = {
    WORKED: 0,
    SICK: 0,
    VACATION: 0,
    SHORT_LEAVE: 0,
    AUTHORIZED: 0,
    HOLIDAY: 0,
    MATERNITY: 0,
    PATERNITY: 0,
    UNPAID: 0,
    TRAINING: 0,
    OTHER: 0,
  }
  
  entries.forEach(entry => {
    const hours = entry.absence_type === 'WORKED' 
      ? entry.worked_hours 
      : (entry.absence_hours || 0)
    totals[entry.absence_type] = (totals[entry.absence_type] || 0) + hours
  })
  
  // Calculate contracted hours for the month (hours_per_week * 4.33)
  const contractedHours = (staff?.hours_per_week || 0) * 4.33
  
  // Calculate total paid hours (everything except UNPAID)
  const totalPaidHours = Object.entries(totals)
    .filter(([type]) => type !== 'UNPAID')
    .reduce((sum, [, hours]) => sum + hours, 0)
  
  // Calculate overtime
  const overtime = Math.max(0, totals.WORKED - contractedHours)
  
  const timesheetData: MonthlyTimesheet = {
    tenant_slug: tenantSlug,
    staff_id: staffId,
    year,
    month,
    total_worked_hours: totals.WORKED,
    total_sick_hours: totals.SICK,
    total_vacation_hours: totals.VACATION,
    total_short_leave_hours: totals.SHORT_LEAVE,
    total_authorized_hours: totals.AUTHORIZED,
    total_holiday_hours: totals.HOLIDAY,
    total_maternity_hours: totals.MATERNITY,
    total_paternity_hours: totals.PATERNITY,
    total_unpaid_hours: totals.UNPAID,
    total_training_hours: totals.TRAINING,
    total_other_hours: totals.OTHER,
    total_paid_hours: totalPaidHours,
    contracted_hours: contractedHours,
    overtime,
    is_closed: false,
  }
  
  const r = await adminDb.upsert<MonthlyTimesheet[]>(
    'monthly_timesheets',
    timesheetData as unknown as Record<string, unknown>,
    { tenantSlug, onConflict: 'tenant_slug,staff_id,year,month', select: '*'}
  )
  if (!r.ok) {
    console.error('Error generating monthly timesheet:', r.error)
    return null
  }
  return Array.isArray(r.data) ? r.data[0] || null : (r.data as any) || null
}

export async function closeMonthlyTimesheet(
  tenantSlug: string, 
  staffId: string, 
  year: number, 
  month: number,
  closedById: string
): Promise<MonthlyTimesheet | null> {
  const ensured = await generateMonthlyTimesheet(tenantSlug, staffId, year, month)
  if (!ensured) {
    console.error('closeMonthlyTimesheet: generateMonthlyTimesheet failed')
    return null
  }

  const r = await adminDb.update<MonthlyTimesheet[]>(
    'monthly_timesheets',
    {
      is_closed: true,
      closed_by: closedById,
      closed_at: new Date().toISOString(),
    },
    { tenant_slug: tenantSlug, staff_id: staffId, year, month },
    { tenantSlug, select: '*'}
  )
  if (!r.ok) {
    console.error('Error closing monthly timesheet:', r.error)
    return null
  }
  return Array.isArray(r.data) ? r.data[0] || null : (r.data as any) || null
}

export async function markTimesheetExported(
  tenantSlug: string, 
  staffId: string, 
  year: number, 
  month: number
): Promise<boolean> {
  const r = await adminDb.update(
    'monthly_timesheets',
    { exported_at: new Date().toISOString() },
    { tenant_slug: tenantSlug, staff_id: staffId, year, month },
    { tenantSlug }
  )
  if (!r.ok) {
    console.error('Error marking timesheet exported:', r.error)
    return false
  }
  return true
}

export async function reopenMonthlyTimesheet(
  tenantSlug: string, 
  staffId: string, 
  year: number, 
  month: number,
  reopenedById: string,
  reason: string
): Promise<boolean> {
  const r = await adminDb.update(
    'monthly_timesheets',
    {
      is_closed: false,
      reopened_at: new Date().toISOString(),
      reopened_by: reopenedById,
      reopen_reason: reason,
    },
    { tenant_slug: tenantSlug, staff_id: staffId, year, month },
    { tenantSlug }
  )
  if (!r.ok) {
    console.error('Error reopening monthly timesheet:', r.error)
    return false
  }
  return true
}

// =====================================================
// TEAM MEMBERS
// =====================================================
export interface TeamMember {
  id?: string
  tenant_slug: string
  name: string
  role?: string
  photo_url?: string
  display_order?: number
  is_active?: boolean
  created_at?: string
  updated_at?: string
}

export async function getTeamMembers(tenantSlug: string): Promise<TeamMember[]> {
  const { data, error } = await supabase
    .from('team_members')
    .select('*')
    .eq('tenant_slug', tenantSlug)
    .eq('is_active', true)
    .order('display_order', { ascending: true })
  
  if (error) {
    console.error('Error fetching team members:', error)
    return []
  }
  return data || []
}

export async function saveTeamMember(member: TeamMember): Promise<TeamMember | null> {
  const payload = {
    name: member.name,
    role: member.role || null,
    photo_url: member.photo_url || null,
    display_order: member.display_order ?? 0,
    is_active: member.is_active ?? true,
  }
  if (member.id) {
    const r = await adminDb.update<TeamMember[]>(
      'team_members',
      { ...payload, updated_at: new Date().toISOString() },
      { id: member.id, tenant_slug: member.tenant_slug },
      { tenantSlug: member.tenant_slug, select: '*' },
    )
    if (!r.ok) {
      console.error('Error updating team member:', r.error)
      return null
    }
    return Array.isArray(r.data) ? r.data[0] || null : (r.data as any) || null
  }
  const r = await adminDb.insert<TeamMember[]>(
    'team_members',
    { ...payload, tenant_slug: member.tenant_slug, is_active: true },
    { tenantSlug: member.tenant_slug, select: '*' },
  )
  if (!r.ok) {
    console.error('Error creating team member:', r.error)
    return null
  }
  return Array.isArray(r.data) ? r.data[0] || null : (r.data as any) || null
}

export async function deleteTeamMember(id: string, tenantSlug: string): Promise<boolean> {
  const r = await adminDb.delete(
    'team_members',
    { id, tenant_slug: tenantSlug },
    { tenantSlug },
  )
  if (!r.ok) {
    console.error('Error deleting team member:', r.error)
    return false
  }
  return true
}

// =====================================================
// GIFT CARDS / CADEAUBONNEN
// =====================================================
export interface GiftCard {
  id?: string
  tenant_slug: string
  code: string
  amount: number
  remaining_amount: number
  occasion?: string
  personal_message?: string
  sender_name?: string
  sender_email?: string
  recipient_name?: string
  recipient_email: string
  stripe_payment_id?: string
  status: 'pending' |  'pending_cash' |  'paid' |  'used' |  'expired'
  is_sent?: boolean
  expires_at?: string
  used_at?: string
  created_at?: string
  updated_at?: string
}

export async function getGiftCards(tenantSlug: string): Promise<GiftCard[]> {
  const { data, error } = await supabase
    .from('gift_cards')
    .select('*')
    .eq('tenant_slug', tenantSlug)
    .order('created_at', { ascending: false })
  
  if (error) {
    console.error('Error fetching gift cards:', error)
    return []
  }
  return data || []
}

export async function getGiftCardByCode(tenantSlug: string, code: string): Promise<GiftCard | null> {
  const { data, error } = await supabase
    .from('gift_cards')
    .select('*')
    .eq('tenant_slug', tenantSlug)
    .eq('code', code)
    .single()
  
  if (error) {
    console.error('Error fetching gift card:', error)
    return null
  }
  return data
}

export async function createGiftCard(giftCard: Omit<GiftCard, 'id' |  'code'>): Promise<GiftCard | null> {
  // Generate unique code
  const code = generateGiftCardCode()
  
  const { data, error } = await supabase
    .from('gift_cards')
    .insert({
      ...giftCard,
      code,
      remaining_amount: giftCard.amount,
      status: 'pending',
    })
    .select()
    .single()
  
  if (error) {
    console.error('Error creating gift card:', error)
    return null
  }
  return data
}

export async function updateGiftCardStatus(
  id: string, 
  status: GiftCard['status'], 
  stripePaymentId?: string
): Promise<boolean> {
  const updateData: Record<string, unknown> = { 
    status,
    updated_at: new Date().toISOString(),
  }
  
  if (stripePaymentId) {
    updateData.stripe_payment_id = stripePaymentId
  }
  
  if (status === 'paid') {
    updateData.is_sent = false // Will be set to true after email is sent
  }
  
  if (status === 'used') {
    updateData.used_at = new Date().toISOString()
    updateData.remaining_amount = 0
  }
  
  const { error } = await supabase
    .from('gift_cards')
    .update(updateData)
    .eq('id', id)
  
  if (error) {
    console.error('Error updating gift card status:', error)
    return false
  }
  return true
}

export async function markGiftCardSent(id: string): Promise<boolean> {
  const { error } = await supabase
    .from('gift_cards')
    .update({ is_sent: true, updated_at: new Date().toISOString() })
    .eq('id', id)
  
  if (error) {
    console.error('Error marking gift card as sent:', error)
    return false
  }
  return true
}

export async function useGiftCard(id: string, amountUsed: number): Promise<boolean> {
  // First get current remaining amount
  const { data: card, error: fetchError } = await supabase
    .from('gift_cards')
    .select('remaining_amount')
    .eq('id', id)
    .single()
  
  if (fetchError || !card) {
    console.error('Error fetching gift card:', fetchError)
    return false
  }
  
  const newRemaining = Math.max(0, card.remaining_amount - amountUsed)
  const newStatus = newRemaining === 0 ? 'used': 'paid'
  
  const { error } = await supabase
    .from('gift_cards')
    .update({ 
      remaining_amount: newRemaining,
      status: newStatus,
      used_at: newRemaining === 0 ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
  
  if (error) {
    console.error('Error using gift card:', error)
    return false
  }
  return true
}

// Helper function to generate unique gift card code
function generateGiftCardCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'// Exclude confusing chars like 0, O, 1, I
  let code = ''
  for (let i = 0; i < 12; i++) {
    if (i > 0 && i % 4 === 0) code += '-'
    code += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return code // Format: XXXX-XXXX-XXXX
}
