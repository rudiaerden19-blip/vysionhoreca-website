import {
  getOrCreateKlantschermSessionToken,
  klantschermPublicUrl,
} from '@/lib/klantscherm-session-token'
import { isKlantschermAliveRecently } from '@/lib/klantscherm-alive'
import {
  applyCustomerDisplayWindowBounds,
  buildCustomerDisplayPopupFeatures,
  isExtendedDesktopSync,
  positionCustomerDisplayWindow,
  prefetchCustomerDisplayBounds,
  pulseApplyCustomerDisplayBounds,
  resolveSecondaryBoundsForOpen,
  resolveSecondaryBoundsViaApi,
  writeCachedSecondaryBounds,
} from '@/lib/kassa-customer-display-window'

export function klantschermPopupWindowName(tenantSlug: string): string {
  return `vysion_klantscherm_${tenantSlug.trim()}`
}

/** Vensters die wij via syncOpen hebben geopend — géén window.open('') (maakt in Electron lege «vysion-print-agent»-vensters). */
const klantschermPopupRefByTenant = new Map<string, Window>()

const RETAIL_OPEN_DEBOUNCE_MS = 45_000
const lastRetailOpenAttemptByTenant = new Map<string, number>()

export type KlantschermPopupOpenOpts = {
  /** Retail winkelkassa: korte pulse, geen focus-spam, debounce heropenen. */
  retailLightPulse?: boolean
  /** Betalen / expliciete klik: debounce overslaan. */
  forceOpen?: boolean
}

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

function shouldSkipRetailAutoOpen(tenantSlug: string, opts?: KlantschermPopupOpenOpts): boolean {
  if (opts?.forceOpen) return false
  if (!opts?.retailLightPulse) return false
  if (typeof window !== 'undefined' && !isExtendedDesktopSync(window.screen)) return true
  if (probeKlantschermPopup(tenantSlug)) return true
  if (isKlantschermAliveRecently(tenantSlug)) return true
  const key = tenantSlug.trim()
  const last = lastRetailOpenAttemptByTenant.get(key) ?? 0
  return Date.now() - last < RETAIL_OPEN_DEBOUNCE_MS
}

/** Opent opnieuw tot het venster er is — idempotent. */
export function ensureKlantschermPopupOpen(
  tenantSlug: string,
  opts?: KlantschermPopupOpenOpts,
): boolean {
  if (probeKlantschermPopup(tenantSlug)) return true
  if (shouldSkipRetailAutoOpen(tenantSlug, opts)) return isKlantschermAliveRecently(tenantSlug)
  return syncOpenKlantschermPopup(tenantSlug, opts) != null
}

/** Opent of hergebruikt klantscherm-popup (sync — geldt als user-gesture bij menu-klik). */
export function syncOpenKlantschermPopup(
  tenantSlug: string,
  opts?: KlantschermPopupOpenOpts,
): Window | null {
  if (typeof window === 'undefined') return null
  const retail = !!opts?.retailLightPulse
  if (retail && shouldSkipRetailAutoOpen(tenantSlug, opts) && !probeKlantschermPopup(tenantSlug)) {
    if (isKlantschermAliveRecently(tenantSlug)) return null
  }
  if (retail) {
    lastRetailOpenAttemptByTenant.set(tenantSlug.trim(), Date.now())
  }

  const tok = getOrCreateKlantschermSessionToken(tenantSlug)
  const url = klantschermPublicUrl(tenantSlug, tok, window.location.origin)
  const winName = klantschermPopupWindowName(tenantSlug)

  const syncBounds = resolveSecondaryBoundsForOpen(window.screen)

  let features =
    'popup=yes,width=520,height=380,menubar=no,toolbar=no,location=no,status=no,scrollbars=yes,resizable=yes'
  if (syncBounds) {
    features = buildCustomerDisplayPopupFeatures(syncBounds)
  }

  const w = window.open(url, winName, features)
  if (!w) return null
  rememberKlantschermPopupRef(tenantSlug, w)
  w.addEventListener('beforeunload', () => rememberKlantschermPopupRef(tenantSlug, null), { once: true })

  const pulseDuration = retail ? 6_000 : 20_000
  const pulseIntervalMs = retail ? 900 : 550
  const focusOnlyFirst = retail ? true : false

  if (syncBounds) {
    applyCustomerDisplayWindowBounds(w, syncBounds)
    pulseApplyCustomerDisplayBounds(w, syncBounds, pulseDuration, {
      intervalMs: pulseIntervalMs,
      focusOnlyFirst,
    })
  }

  void prefetchCustomerDisplayBounds(window)
  void (async () => {
    const fresh = await resolveSecondaryBoundsViaApi(window)
    const bounds = fresh ?? syncBounds
    if (fresh) writeCachedSecondaryBounds(fresh)
    if (bounds && !w.closed) {
      pulseApplyCustomerDisplayBounds(w, bounds, pulseDuration, {
        intervalMs: pulseIntervalMs,
        focusOnlyFirst,
      })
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
  syncOpenKlantschermPopup(tenantSlug, { retailLightPulse: true })
}