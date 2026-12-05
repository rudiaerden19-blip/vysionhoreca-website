/** Retail guard: klantscherm-tab/popup leeft — voorkomt spam window.open vanuit kassa. */

export function klantschermAliveStorageKey(tenantSlug: string): string {
  return `vysion_klantscherm_alive_${tenantSlug.trim()}`
}

export function writeKlantschermAlive(tenantSlug: string): void {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.setItem(klantschermAliveStorageKey(tenantSlug), String(Date.now()))
  } catch {
    /* private mode */
  }
}

export function isKlantschermAliveRecently(tenantSlug: string, maxAgeMs = 20_000): boolean {
  if (typeof window === 'undefined') return false
  try {
    const raw = sessionStorage.getItem(klantschermAliveStorageKey(tenantSlug))
    const at = Number(raw)
    if (!Number.isFinite(at) || at <= 0) return false
    return Date.now() - at <= maxAgeMs
  } catch {
    return false
  }
}