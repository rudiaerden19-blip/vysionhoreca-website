/** Oh Green tafelsync = zelfde pad als andere tenants (adminDb + realtime). Geen aparte mirror-API. */
export const OH_GREEN_MIRROR_POLL_MS = 1_500
export const OH_GREEN_MIRROR_PERSIST_DEBOUNCE_MS = 350
export const OH_GREEN_MIRROR_PULL_EVENT = 'vysion-oh-green-mirror-pull'

export function kassaOhGreenMirrorSyncEnabled(
  _slug?: string | null,
  _businessName?: string | null,
): boolean {
  return false
}

export function dispatchOhGreenMirrorPull(tenantSlug: string): void {
  if (typeof window === 'undefined') return
  const slug = tenantSlug.trim()
  if (!slug) return
  window.dispatchEvent(
    new CustomEvent(OH_GREEN_MIRROR_PULL_EVENT, { detail: { tenantSlug: slug } }),
  )
}
