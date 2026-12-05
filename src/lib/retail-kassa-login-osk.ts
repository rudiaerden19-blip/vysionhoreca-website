/**
 * Zaak-login (/login?next=…) — AZERTY OSK alleen wanneer de bestemming retail-kassa is.
 * Horeca /admin/kassa en andere admin-paden: geen login-OSK-shell.
 */
export function isRetailKassaLoginNextPath(next: string | null | undefined): boolean {
  const raw = (next ?? '').trim()
  if (!raw) return false
  try {
    const decoded = decodeURIComponent(raw)
    const path = (decoded.startsWith('/') ? decoded : `/${decoded}`).split('?')[0] ?? ''
    return retailKassaAdminPath(path)
  } catch {
    const path = (raw.startsWith('/') ? raw : `/${raw}`).split('?')[0] ?? ''
    return retailKassaAdminPath(path)
  }
}

function retailKassaAdminPath(path: string): boolean {
  if (/\/admin\/retail-kassa(?:\/|$)/i.test(path)) return true
  /** Subdomein-login: `?next=/admin/retail-kassa` vóór canonicalisatie. */
  if (/^\/admin\/retail-kassa(?:\/|$)/i.test(path)) return true
  return false
}

/** Eerste client-paint: `useSearchParams` kan één frame achterlopen op /login. */
export function readRetailKassaLoginNextFromWindow(): boolean {
  if (typeof window === 'undefined') return false
  return isRetailKassaLoginNextPath(new URLSearchParams(window.location.search).get('next'))
}