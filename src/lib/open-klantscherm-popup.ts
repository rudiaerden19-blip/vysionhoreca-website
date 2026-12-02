import {
  getOrCreateKlantschermSessionToken,
  klantschermPublicUrl,
} from '@/lib/klantscherm-session-token'
import {
  applyCustomerDisplayWindowBounds,
  buildCustomerDisplayPopupFeatures,
  heuristicSecondaryBoundsSync,
  positionCustomerDisplayWindow,
  prefetchCustomerDisplayBounds,
  pulseApplyCustomerDisplayBounds,
  readCachedSecondaryBounds,
  resolveSecondaryBoundsViaApi,
  writeCachedSecondaryBounds,
} from '@/lib/kassa-customer-display-window'

export function klantschermPopupWindowName(tenantSlug: string): string {
  return `vysion_klantscherm_${tenantSlug.trim()}`
}

/** Vensters die wij via syncOpen hebben geopend — géén window.open('') (maakt in Electron lege «vysion-print-agent»-vensters). */
const klantschermPopupRefByTenant = new Map<string, Window>()

function rememberKlantschermPopupRef(tenantSlug: string, w: Window | null): void {
  const key = tenantSlug.trim()
  if (!w) {
    klantschermPopupRefByTenant.delete(key)
    return
  }
  klantschermPopupRefByTenant.set(key, w)
}

/** Alleen voor tests / tegengestelde pagina-reset. */
export function clearKlantschermPopupRef(tenantSlug: string): void {
  rememberKlantschermPopupRef(tenantSlug, null)
}

/** Bestaat de klantscherm-popup nog (zelfde browser-sessie)? */
export function probeKlantschermPopup(tenantSlug: string): Window | null {
  if (typeof window === 'undefined') return null
  const key = tenantSlug.trim()
  const w = klantschermPopupRefByTenant.get(key)
  if (!w) return null
  try {
    if (w.closed) {
      klantschermPopupRefByTenant.delete(key)
      return null
    }
    return w
  } catch {
    klantschermPopupRefByTenant.delete(key)
    return null
  }
}

/** Opent opnieuw tot het venster er is — idempotent. */
export function ensureKlantschermPopupOpen(tenantSlug: string): boolean {
  if (probeKlantschermPopup(tenantSlug)) return true
  return syncOpenKlantschermPopup(tenantSlug) != null
}

/** Opent of hergebruikt klantscherm-popup (sync — geldt als user-gesture bij menu-klik). */
export function syncOpenKlantschermPopup(tenantSlug: string): Window | null {
  if (typeof window === 'undefined') return null
  const tok = getOrCreateKlantschermSessionToken(tenantSlug)
  const url = klantschermPublicUrl(tenantSlug, tok, window.location.origin)
  const winName = klantschermPopupWindowName(tenantSlug)

  const cached = readCachedSecondaryBounds()
  const heuristic = heuristicSecondaryBoundsSync(window.screen)
  const syncBounds = cached ?? heuristic

  let features =
    'popup=yes,width=520,height=380,menubar=no,toolbar=no,location=no,status=no,scrollbars=yes,resizable=yes'
  if (syncBounds) {
    features = buildCustomerDisplayPopupFeatures(syncBounds)
  }

  const w = window.open(url, winName, features)
  if (!w) return null
  rememberKlantschermPopupRef(tenantSlug, w)
  w.addEventListener('beforeunload', () => rememberKlantschermPopupRef(tenantSlug, null), { once: true })

  if (syncBounds) {
    applyCustomerDisplayWindowBounds(w, syncBounds)
    pulseApplyCustomerDisplayBounds(w, syncBounds, 20_000, { focusOnlyFirst: false })
  }

  void prefetchCustomerDisplayBounds(window)
  void (async () => {
    const fresh = await resolveSecondaryBoundsViaApi(window)
    const bounds = fresh ?? syncBounds
    if (fresh) writeCachedSecondaryBounds(fresh)
    if (bounds && !w.closed) {
      pulseApplyCustomerDisplayBounds(w, bounds, 20_000, { focusOnlyFirst: false })
      await positionCustomerDisplayWindow(w)
    }
  })()

  return w
}

export function isRetailKassaPosHref(href: string, tenantSlug: string): boolean {
  const path = href.replace(/\?.*$/, '').replace(/\/+$/, '')
  return path.endsWith(`/shop/${tenantSlug}/admin/retail-kassa`)
}

export function openKlantschermBeforeRetailKassaNav(
  href: string,
  tenantSlug: string,
  klantschermOn: boolean,
): void {
  if (!klantschermOn || !isRetailKassaPosHref(href, tenantSlug)) return
  syncOpenKlantschermPopup(tenantSlug)
}