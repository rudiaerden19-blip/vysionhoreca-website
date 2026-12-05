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
    return /\/admin\/retail-kassa(?:\/|$)/i.test(path)
  } catch {
    return /\/admin\/retail-kassa(?:\/|$)/i.test(raw)
  }
}