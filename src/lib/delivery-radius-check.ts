import type { SupabaseClient } from '@supabase/supabase-js'
import { geocodeDeliveryAddress } from '@/lib/delivery-address-geocode'
import {
  formatDeliveryAddressParts,
  haversineDistanceKm,
  isWithinDeliveryRadiusKm,
} from '@/lib/delivery-radius'
import { tenantSlugQueryVariants } from '@/lib/tenant-slug-variants'

export type DeliveryRadiusCheckReason =
  | 'pickup_ok'
  | 'within_radius'
  | 'out_of_radius'
  | 'geocode_failed'
  | 'shop_address_incomplete'
  | 'delivery_disabled'

export type DeliveryRadiusCheckResult = {
  allowed: boolean
  reason: DeliveryRadiusCheckReason
  distanceKm: number | null
  maxRadiusKm: number | null
}

export type CustomerDeliveryAddressInput = {
  address: string
  postal_code: string
  city: string
}

export async function checkDeliveryRadiusForTenant(
  supabase: SupabaseClient,
  tenantSlug: string,
  orderType: 'pickup' | 'delivery',
  customer: CustomerDeliveryAddressInput,
): Promise<DeliveryRadiusCheckResult> {
  if (orderType !== 'delivery') {
    return { allowed: true, reason: 'pickup_ok', distanceKm: null, maxRadiusKm: null }
  }

  const slugVariants = tenantSlugQueryVariants(tenantSlug)

  let deliveryRow: { delivery_enabled?: boolean; delivery_radius_km?: number } | null = null
  for (const slug of slugVariants) {
    const { data } = await supabase
      .from('delivery_settings')
      .select('delivery_enabled, delivery_radius_km')
      .eq('tenant_slug', slug)
      .maybeSingle()
    if (data) {
      deliveryRow = data
      break
    }
  }

  if (!deliveryRow?.delivery_enabled) {
    return { allowed: false, reason: 'delivery_disabled', distanceKm: null, maxRadiusKm: null }
  }

  const maxRadiusKm = Number(deliveryRow.delivery_radius_km)
  if (!Number.isFinite(maxRadiusKm) || maxRadiusKm <= 0) {
    return {
      allowed: false,
      reason: 'out_of_radius',
      distanceKm: null,
      maxRadiusKm: Number.isFinite(maxRadiusKm) ? maxRadiusKm : null,
    }
  }

  let tenantSettings: {
    address?: string | null
    postal_code?: string | null
    city?: string | null
    country?: string | null
  } | null = null
  for (const slug of slugVariants) {
    const { data } = await supabase
      .from('tenant_settings')
      .select('address, postal_code, city, country')
      .eq('tenant_slug', slug)
      .maybeSingle()
    if (data) {
      tenantSettings = data
      break
    }
  }

  const shopQuery = formatDeliveryAddressParts({
    address: tenantSettings?.address,
    postal_code: tenantSettings?.postal_code,
    city: tenantSettings?.city,
    country: tenantSettings?.country,
  })
  if (!shopQuery) {
    return { allowed: false, reason: 'shop_address_incomplete', distanceKm: null, maxRadiusKm }
  }

  const customerQuery = formatDeliveryAddressParts({
    address: customer.address,
    postal_code: customer.postal_code,
    city: customer.city,
    country: tenantSettings?.country,
  })
  if (!customerQuery) {
    return { allowed: false, reason: 'geocode_failed', distanceKm: null, maxRadiusKm }
  }

  const shopCoords = await geocodeDeliveryAddress(shopQuery)
  const customerCoords = await geocodeDeliveryAddress(customerQuery)
  if (!shopCoords || !customerCoords) {
    return { allowed: false, reason: 'geocode_failed', distanceKm: null, maxRadiusKm }
  }

  const distanceKm = haversineDistanceKm(
    shopCoords.lat,
    shopCoords.lon,
    customerCoords.lat,
    customerCoords.lon,
  )

  if (isWithinDeliveryRadiusKm(distanceKm, maxRadiusKm)) {
    return {
      allowed: true,
      reason: 'within_radius',
      distanceKm: Math.round(distanceKm * 10) / 10,
      maxRadiusKm,
    }
  }

  return {
    allowed: false,
    reason: 'out_of_radius',
    distanceKm: Math.round(distanceKm * 10) / 10,
    maxRadiusKm,
  }
}