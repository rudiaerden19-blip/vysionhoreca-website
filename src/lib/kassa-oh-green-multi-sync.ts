import { isOhGreenKassaTenant } from '@/lib/kassa-oh-green-discount'

/** Oh Green: geen aparte mirror-API — wel debounced adminDb-persist tussen twee kassa’s. */
export const OH_GREEN_MIRROR_POLL_MS = 1_500
export const OH_GREEN_MIRROR_PERSIST_DEBOUNCE_MS = 350
export const OH_GREEN_MIRROR_PULL_EVENT = 'vysion-oh-green-mirror-pull'

/** Legacy mirror-route (/api/kassa/oh-green/*) — uit; veroorzaakte lege pulls. */
export function kassaOhGreenMirrorSyncEnabled(
  _slug?: string | null,
  _businessName?: string | null,
): boolean {
  return false
}

/** Twee Oh Green-kassa’s: zelfde adminDb + realtime als andere tenants, plus mand-sync bij open kar. */
export function kassaOhGreenDualKassaTableSyncEnabled(
  slug: string | null | undefined,
  businessName?: string | null,
): boolean {
  return isOhGreenKassaTenant(slug, businessName)
}

export function dispatchOhGreenMirrorPull(tenantSlug: string): void {
  if (typeof window === 'undefined') return
  const slug = tenantSlug.trim()
  if (!slug) return
  window.dispatchEvent(
    new CustomEvent(OH_GREEN_MIRROR_PULL_EVENT, { detail: { tenantSlug: slug } }),
  )
}
