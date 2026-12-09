import { isOhGreenKassaTenant } from '@/lib/kassa-oh-green-discount'

/** Oh Green: twee kassa's — gespiegelde tafelmand (andere tenants: uit). */
export const OH_GREEN_MIRROR_POLL_MS = 1_500
export const OH_GREEN_MIRROR_PERSIST_DEBOUNCE_MS = 350
export const OH_GREEN_MIRROR_PULL_EVENT = 'vysion-oh-green-mirror-pull'

export function kassaOhGreenMirrorSyncEnabled(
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
