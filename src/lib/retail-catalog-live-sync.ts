/** Zelfde browser: product verwijderd in admin → kassa-catalogus direct verversen. */

const CHANNEL_PREFIX = 'vysion-retail-catalog:'

function channelName(tenantSlug: string): string {
  return `${CHANNEL_PREFIX}${tenantSlug.trim().toLowerCase()}`
}

export function notifyRetailCatalogChanged(tenantSlug: string): void {
  if (typeof window === 'undefined' || !tenantSlug.trim()) return
  try {
    const ch = new BroadcastChannel(channelName(tenantSlug))
    ch.postMessage({ ts: Date.now() })
    ch.close()
  } catch {
    /* Safari oud / geen BC */
  }
}

export function subscribeRetailCatalogChanged(
  tenantSlug: string,
  onChange: () => void,
): () => void {
  if (typeof window === 'undefined' || !tenantSlug.trim()) return () => {}
  let ch: BroadcastChannel | null = null
  try {
    ch = new BroadcastChannel(channelName(tenantSlug))
    ch.onmessage = () => onChange()
  } catch {
    return () => {}
  }
  return () => {
    ch?.close()
  }
}