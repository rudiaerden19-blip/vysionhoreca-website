'use client'

import './kassa-help-modal-bounds.css'
import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useLanguage, type Locale } from '@/i18n'
import { getTenantSettings } from '@/lib/admin-api'
import {
  adminPathToModule,
  getAdminKassaEntryHref,
  getFirstAccessibleAdminPath,
  isReservationsSoftwareTenant,
  isShopAdminAnyPosPath,
  isHorecaKassaPosScreenEnabled,
  isRetailKassaPosScreenEnabled,
  isShopAdminKassaPosPath,
  isShopAdminRetailKassaPosPath,
  isShopAdminVysionMusicPath,
  normalizeShopAdminPathname,
  type TenantModuleId,
} from '@/lib/tenant-modules'
import {
  getSubmenuIdForPathname,
  hasShopAdminPathAccess,
  isAdminSubmenuEnabled,
  isSubmenuForcedOn,
} from '@/lib/admin-hamburger-modules'
import { retailKlantschermBroadcastEnabled } from '@/lib/kassa-klantscherm-pos-gate'
import { openKlantschermBeforeRetailKassaNav } from '@/lib/open-klantscherm-popup'
import {
  TenantModuleFlagsProvider,
  useTenantModuleFlagsContext,
} from '@/lib/tenant-module-flags-context'
import { LocaleFlagEmoji } from '@/components/LocaleFlagEmoji'
import { AdminHamburgerMenu } from '@/components/AdminHamburgerMenu'
import {
  KassaHelpVideoProvider,
  useKassaHelpVideoSessionOptional,
} from '@/components/kassa/KassaHelpVideoSession'
import { KassaRegisterSuspenseFallback } from '@/components/KassaRegisterSuspenseFallback'
import { AdminWindowsOskSupport } from '@/hooks/useScrollFocusedInputAboveKeyboard'
import { OskLegacyFieldCleanup } from '@/components/admin/OskLegacyFieldCleanup'
import { isKassaAzertyOskManualOpenEnabled } from '@/lib/kassa-azerty-osk'
import { isKassaLayoutPreviewSearchParams } from '@/lib/kassa-layout-preview'
import { KassaAzertyOskHeaderToggle } from '@/components/kassa/KassaAzertyOskHeaderToggle'
import {
  buildShopInternalReturnPath,
  clearTenantOwnerSession,
  isSuperAdminLoggedIn,
  isOwnerSessionFreshForTenant,
  redirectToShopOwnerLogin,
  verifyShopAdminApiSession,
} from '@/lib/auth-headers'
import {
  mirrorSuperadminSessionFromCookieToLocalStorage,
  peekSuperadminFromBrowserCookie,
} from '@/lib/superadmin-cookies'
import {
  ReservationOwnerAlertProvider,
  useReservationOwnerAlert,
} from '@/components/ReservationOwnerAlertProvider'
import {
  isMarketingDemoTenantSlug,
  isPublicDemoKassaSearch,
  persistPublicDemoSessionIfNeeded,
  publicDemoSessionMatchesTenant,
} from '@/lib/demo-links'
import {
  clearAllOwnerPinUnlockSessions,
  clearOwnerPinUnlockSession,
  isReportsAdminRestPath,
  lagoonStrictReportsPinEnabled,
} from '@/lib/lagoon-reports-pin-gate'
import { AdminReportPinShell } from '@/components/AdminReportPinShell'

interface AdminLayoutProps {
  children: React.ReactNode
  params: { tenant: string }
}

// Vergrendel-knop in topbalk op deze admin-subroutes — niet op dashboard/rapporten/producten/…
const LOCK_PAGES = ['categorieen']

export default function AdminLayout({ children, params }: AdminLayoutProps) {
  return (
    <TenantModuleFlagsProvider tenantSlug={params.tenant}>
      <KassaHelpVideoProvider tenantSlug={params.tenant}>
        <AdminLayoutBody params={params}>{children}</AdminLayoutBody>
      </KassaHelpVideoProvider>
    </TenantModuleFlagsProvider>
  )
}

function AdminLayoutBody({ children, params }: AdminLayoutProps) {
  const kassaHelpSession = useKassaHelpVideoSessionOptional()
  const kassaHelpOpen = kassaHelpSession?.open === true
  const pathname = usePathname()
  const adminPath = normalizeShopAdminPathname(pathname, params.tenant)
  const isHorecaKassaPos = isShopAdminKassaPosPath(adminPath, params.tenant)
  const isRetailKassaPos = isShopAdminRetailKassaPosPath(adminPath, params.tenant)
  const isVysionMusic = isShopAdminVysionMusicPath(adminPath, params.tenant)
  const isAnyKassaPos = isHorecaKassaPos || isRetailKassaPos || isVysionMusic
  const router = useRouter()
  const { t } = useLanguage()
  const [tenantExists, setTenantExists] = useState<boolean | null>(null)
  const [adminHeaderTitle, setAdminHeaderTitle] = useState(() =>
    params.tenant
      .split('-')
      .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')
  )
  const [loading, setLoading] = useState(true)
  /** Na mount: superadmin (platform) óf zaak-eigenaar met wachtwoord vandaag. Klanten zonder geldige `vysion_tenant`blijven naar /login — géén automatische tenant-sessie via cookies. */
  /** `verifying`= client dacht ingelogd; wacht op `/api/auth/verify-tenant-session`(zelfde regels als schrijf-API’s). */
  const [adminAccess, setAdminAccess] = useState<'pending' |  'verifying' |  'ok' |  'login'>('pending')
  const baseUrl = `/shop/${params.tenant}/admin`
  const {
    moduleAccess,
    enabledModulesJson,
    featureLabelPrinting,
    loading: modulesLoading,
  } = useTenantModuleFlagsContext()

  const showLockButton = LOCK_PAGES.some(p => adminPath.includes(`/admin/${p}`))

  const isAdminDashboardRoot =
    adminPath === baseUrl || adminPath === `${baseUrl}/`

  /** Lagoon: geen gedeelde PIN-unlock op rapportroutes (personeel opzelfde tablet). */
  useEffect(() => {
    if (!lagoonStrictReportsPinEnabled(params.tenant)) return
    const rest = adminPath.startsWith(baseUrl) ? adminPath.slice(baseUrl.length) : adminPath
    const onReport = isReportsAdminRestPath(rest)
    if (onReport) clearAllOwnerPinUnlockSessions()
    return () => {
      clearOwnerPinUnlockSession(params.tenant)
      clearAllOwnerPinUnlockSessions()
    }
  }, [adminPath, baseUrl, params.tenant])

  useEffect(() => {
    async function checkTenant() {
      setLoading(true)
      const fromSlug = params.tenant
        .split('-')
        .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ')
      setAdminHeaderTitle(fromSlug)
      const tenantData = await getTenantSettings(params.tenant)
      setTenantExists(tenantData !== null)
      const bn = tenantData?.business_name?.trim()
      setAdminHeaderTitle(bn || fromSlug)
      setLoading(false)
    }
    checkTenant()
  }, [params.tenant])

  useEffect(() => {
    setAdminAccess('pending')
  }, [params.tenant])

  /**
   * Marketing-demo (frituurnolim / frituur-nolim): `?demo=bekijk`of `alleen_lezen=1`, of actieve
   * sessie na eerdere demo-URL — hele /admin/* zonder login (niet alleen kassa).
   */
  const [demoPublicUnauthenticated, setDemoPublicUnauthenticated] = useState(false)
  /** Pas ná mount: localStorage/cookie — anders Safari hydration (server ≠ eerste client-HTML). */
  const [clientAuthReady, setClientAuthReady] = useState(false)

  useLayoutEffect(() => {
    setClientAuthReady(true)
  }, [])

  useLayoutEffect(() => {
    if (typeof window === 'undefined') return
    if (!isMarketingDemoTenantSlug(params.tenant)) {
      setDemoPublicUnauthenticated(false)
      return
    }
    if (!adminPath.startsWith(baseUrl)) {
      setDemoPublicUnauthenticated(false)
      return
    }
    const q = window.location.search
    if (isPublicDemoKassaSearch(q)) {
      persistPublicDemoSessionIfNeeded(params.tenant, q)
      setDemoPublicUnauthenticated(true)
      return
    }
    if (publicDemoSessionMatchesTenant(params.tenant)) {
      setDemoPublicUnauthenticated(true)
      return
    }
    setDemoPublicUnauthenticated(false)
  }, [params.tenant, adminPath, baseUrl])

  useLayoutEffect(() => {
    if (tenantExists === false) return
    if (typeof window === 'undefined') return
    /** POS: auth meteen (niet wachten op getTenantSettings) — voorkomt audio vóór login. */
    if (!isAnyKassaPos && (loading || tenantExists === null)) return

    const stripHandoffParamFromSearch = (search: string) => {
      if (!search || search === '?') return ''
      const raw = search.startsWith('?') ? search.slice(1) : search
      const p = new URLSearchParams(raw)
      p.delete('sa_handoff')
      const s = p.toString()
      return s ? `?${s}`: ''
    }

    const removeHandoffFromAddressBar = () => {
      const clean = stripHandoffParamFromSearch(window.location.search)
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${clean}${window.location.hash}`
      )
    }

    const goTenantLogin = () => {
      setAdminAccess('login')
      const clean = stripHandoffParamFromSearch(window.location.search)
      const next = buildShopInternalReturnPath(
        params.tenant,
        window.location.pathname,
        clean
      )
      // Volledige navigatie: voorkomt vastloper tussen client router.replace, RSC en middleware
      // (superadmin-cookie op /login → 302 terug naar /shop terwijl client superadmin nog niet ziet).
      window.location.assign(`${window.location.origin}/login?next=${encodeURIComponent(next)}`)
    }

    mirrorSuperadminSessionFromCookieToLocalStorage()
    const sp = new URLSearchParams(
      window.location.search.startsWith('?') ? window.location.search.slice(1) : window.location.search
    )
    const fromSaHandoff = sp.get('sa_handoff') === '1'

    if (demoPublicUnauthenticated) {
      setAdminAccess('ok')
      return
    }

    if (isKassaLayoutPreviewSearchParams(sp)) {
      mirrorSuperadminSessionFromCookieToLocalStorage()
      if (isSuperAdminLoggedIn() || peekSuperadminFromBrowserCookie()) {
        setAdminAccess('verifying')
        return
      }
    }

    const hasAccess =
      isSuperAdminLoggedIn() || isOwnerSessionFreshForTenant(params.tenant)

    if (hasAccess) {
      if (fromSaHandoff) removeHandoffFromAddressBar()
      setAdminAccess('verifying')
      return
    }

    // Direct na superadmin-handoff: cookie kan vlak na 302 nog niet in document.cookie staan — één korte retry.
    if (fromSaHandoff) {
      let cancelled = false
      const t = window.setTimeout(() => {
        if (cancelled) return
        mirrorSuperadminSessionFromCookieToLocalStorage()
        if (isSuperAdminLoggedIn() || isOwnerSessionFreshForTenant(params.tenant)) {
          removeHandoffFromAddressBar()
          setAdminAccess('verifying')
        } else if (peekSuperadminFromBrowserCookie()) {
          mirrorSuperadminSessionFromCookieToLocalStorage()
          if (isSuperAdminLoggedIn() || isOwnerSessionFreshForTenant(params.tenant)) {
            removeHandoffFromAddressBar()
            setAdminAccess('verifying')
          } else {
            goTenantLogin()
          }
        } else {
          goTenantLogin()
        }
      }, 100)
      return () => {
        cancelled = true
        window.clearTimeout(t)
      }
    }

    goTenantLogin()
  }, [loading, tenantExists, params.tenant, demoPublicUnauthenticated, isAnyKassaPos])

  /** Server moet dezelfde sessie zien als schrijf-API’s; ruimt verouderde `vysion_tenant`op bij mismatch. */
  useEffect(() => {
    if (adminAccess !== 'verifying') return
    if (demoPublicUnauthenticated) return
    if (typeof window === 'undefined') return

    let cancelled = false

    const finishLogin = () => {
      if (cancelled) return
      setAdminAccess('login')
      redirectToShopOwnerLogin(params.tenant)
    }

    void (async () => {
      let outcome = await verifyShopAdminApiSession(params.tenant)
      if (cancelled) return

      if (outcome === 'ok') {
        setAdminAccess('ok')
        return
      }

      if (outcome === 'network_error') {
        console.error('[admin] verify-tenant-session unreachable after retries; allowing UI')
        setAdminAccess('ok')
        return
      }

      clearTenantOwnerSession()
      mirrorSuperadminSessionFromCookieToLocalStorage()
      outcome = await verifyShopAdminApiSession(params.tenant)
      if (cancelled) return

      if (outcome === 'ok') {
        setAdminAccess('ok')
        return
      }
      if (outcome === 'network_error') {
        setAdminAccess('ok')
        return
      }

      finishLogin()
    })()

    return () => {
      cancelled = true
    }
  }, [adminAccess, params.tenant, demoPublicUnauthenticated])

  /**
   * Welkom-splash (/welkom) wordt getoond vanuit admin/page als `vysion_welcomed_*`ontbreekt.
   * Wie eerst een subpagina opent (b.v. Rapporten) had die flag niet → bij later bezoek aan
   * /admin springt de app "ineens" naar het ENTER-scherm. Zet de flag hier als we al op een
   * admin-subroute zitten (niet alleen dashboard-root).
   */
  useEffect(() => {
    try {
      const key = `vysion_welcomed_${params.tenant}`
      if (sessionStorage.getItem(key)) return
      if (adminPath.includes('/kassa')) return
      const root = `/shop/${params.tenant}/admin`
      const isDashboardRoot = adminPath === root || adminPath === `${root}/`
      if (!isDashboardRoot) {
        sessionStorage.setItem(key, 'true')
      }
    } catch { /* ignore */ }
  }, [params.tenant, adminPath])

  /** Overzicht en andere admin-pagina’s: altijd bovenaan (geen witte band na kassa / browser scroll-restore). */
  useLayoutEffect(() => {
    if (typeof window === 'undefined') return
    if (adminPath.includes('/kassa')) return
    window.scrollTo(0, 0)
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
  }, [adminPath])

  useEffect(() => {
    if (loading || modulesLoading || tenantExists === false) return
    if (demoPublicUnauthenticated) return
    if (adminPath.includes('/admin/pincode')) return

    const adminRoot = `/shop/${params.tenant}/admin`
    const isAdminHome =
      adminPath === adminRoot || adminPath === `${adminRoot}/`
    if (
      isReservationsSoftwareTenant(moduleAccess, enabledModulesJson) &&
      isAdminHome
    ) {
      router.replace(getFirstAccessibleAdminPath(params.tenant, moduleAccess, enabledModulesJson))
      return
    }
    if (isAdminHome) {
      const posHref = getAdminKassaEntryHref(
        params.tenant,
        moduleAccess,
        enabledModulesJson,
      )
      if (posHref) {
        router.replace(posHref)
        return
      }
    }

    const gate = adminPathToModule(adminPath, params.tenant)
    if (
      gate.kind === 'module' &&
      !hasShopAdminPathAccess(adminPath, params.tenant, moduleAccess, enabledModulesJson)
    ) {
      router.replace(
        getFirstAccessibleAdminPath(params.tenant, moduleAccess, enabledModulesJson)
      )
      return
    }
    const subId = getSubmenuIdForPathname(adminPath, params.tenant, moduleAccess)
    if (
      !isShopAdminAnyPosPath(adminPath, params.tenant) &&
      subId &&
      !isSubmenuForcedOn(subId) &&
      !isAdminSubmenuEnabled(
        subId,
        params.tenant,
        moduleAccess,
        enabledModulesJson
      )
    ) {
      router.replace(
        getFirstAccessibleAdminPath(params.tenant, moduleAccess, enabledModulesJson)
      )
      return
    }
  }, [
    loading,
    modulesLoading,
    tenantExists,
    adminPath,
    params.tenant,
    moduleAccess,
    enabledModulesJson,
    router,
    demoPublicUnauthenticated,
  ])

  const ownerSessionFreshOnClient =
    clientAuthReady && isOwnerSessionFreshForTenant(params.tenant)

  /** Kassa alleen na login-verify — nooit vóór /login (pending/login). */
  const canShowKassaPos =
    demoPublicUnauthenticated ||
    (clientAuthReady && isSuperAdminLoggedIn()) ||
    adminAccess === 'ok' ||
    (adminAccess === 'verifying' && ownerSessionFreshOnClient)

  const renderKassaPosChildren = () => {
    if (isVysionMusic) {
      if (demoPublicUnauthenticated) return <>{children}</>
      if (typeof window !== 'undefined' && isSuperAdminLoggedIn()) return <>{children}</>
      const musicAllowed =
        modulesLoading ||
        isAdminSubmenuEnabled('sm_kassa_muziek', params.tenant, moduleAccess, enabledModulesJson)
      return (
        <KassaPosSilentModuleRedirect
          tenant={params.tenant}
          access={moduleAccess}
          enabledModulesJson={enabledModulesJson}
          redirectWhen={!musicAllowed}
        >
          {children}
        </KassaPosSilentModuleRedirect>
      )
    }
    if (isHorecaKassaPos) {
      if (demoPublicUnauthenticated) {
        return <>{children}</>
      }
      if (typeof window !== 'undefined' && isSuperAdminLoggedIn()) {
        return <>{children}</>
      }
      const horecaAllowed = modulesLoading || isHorecaKassaPosScreenEnabled(moduleAccess)
      return (
        <KassaPosSilentModuleRedirect
          tenant={params.tenant}
          access={moduleAccess}
          enabledModulesJson={enabledModulesJson}
          redirectWhen={!horecaAllowed}
        >
          {children}
        </KassaPosSilentModuleRedirect>
      )
    }

    if (isRetailKassaPos) {
      const retailAllowed =
        modulesLoading ||
        isRetailKassaPosScreenEnabled(moduleAccess, enabledModulesJson)
      return (
        <KassaPosSilentModuleRedirect
          tenant={params.tenant}
          access={moduleAccess}
          enabledModulesJson={enabledModulesJson}
          redirectWhen={!retailAllowed}
        >
          {children}
        </KassaPosSilentModuleRedirect>
      )
    }

    return null
  }

  /**
   * Kassa-POS: geen admin-laadschermen na login; vóór login geen kassa/audio (leeg grijs).
   */
  if (isAnyKassaPos) {
    if (tenantExists === false) {
      return (
        <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-12 shadow-xl max-w-md w-full text-center">
            <span className="text-6xl mb-6 block"></span>
            <h1 className="text-2xl font-bold text-gray-900 mb-4">{t('adminLayout.shopNotFound')}</h1>
            <p className="text-gray-600 mb-6">{t('adminLayout.shopNotFoundDesc')}</p>
            <a href="https://www.vysion-kassa.com" className="text-blue-600 hover:text-blue-700 font-medium inline-block">
              {t('adminLayout.backToVysion')}
            </a>
          </div>
        </div>
      )
    }
    if (!canShowKassaPos) {
      return <KassaRegisterSuspenseFallback />
    }
    return renderKassaPosChildren()
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">{t('adminLayout.loading')}</p>
        </div>
      </div>
    )
  }

  if (tenantExists === false) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl p-12 shadow-xl max-w-md w-full text-center">
          <span className="text-6xl mb-6 block"></span>
          <h1 className="text-2xl font-bold text-gray-900 mb-4">{t('adminLayout.shopNotFound')}</h1>
          <p className="text-gray-600 mb-6">{t('adminLayout.shopNotFoundDesc')}</p>
          <a href="https://www.vysion-kassa.com" className="text-blue-600 hover:text-blue-700 font-medium inline-block">
            {t('adminLayout.backToVysion')}
          </a>
        </div>
      </div>
    )
  }

  if (tenantExists && adminAccess !== 'ok') {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600">
            {adminAccess === 'login'? t('adminLayout.redirectLogin') : t('adminLayout.loading')}
          </p>
        </div>
      </div>
    )
  }

  const azertyOskHeaderToggle =
    isKassaAzertyOskManualOpenEnabled(params.tenant) && !isHorecaKassaPos

  return (
    <ReservationOwnerAlertProvider
      tenantSlug={params.tenant}
      enabled={
        !modulesLoading &&
        !!moduleAccess.reservaties &&
        isReservationsSoftwareTenant(moduleAccess, enabledModulesJson)
      }
    >
      <div
        style={{ maxWidth: '100%', overflowX: 'hidden', width: '100%' }}
        className={
          kassaHelpOpen
            ? 'flex h-full min-h-0 flex-col overflow-hidden bg-gray-100'
            : 'min-h-screen bg-gray-100'
        }
      >
        {/* ── Zwarte topbalk (zelfde stijl als kassa). Z-index 100 — modals/dialoog: min. z-[130] zodat ze boven deze balk blijven (iPad). ── */}
        <div
          className={`z-[100] grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 bg-black px-2 sm:px-3 ${
            kassaHelpOpen ? 'relative shrink-0' : 'fixed top-0 left-0 right-0'
          }`}
          style={{ height: 56, gridTemplateColumns: 'auto 1fr auto' }}
        >
          <div className="flex min-w-0 items-center gap-2 justify-self-start">
            <AdminHamburgerMenu
              tenantSlug={params.tenant}
              requireOwnerPinToOpen={
                isAnyKassaPos && lagoonStrictReportsPinEnabled(params.tenant)
              }
            />
            {!modulesLoading &&
              isReservationsSoftwareTenant(moduleAccess, enabledModulesJson) && (
              <ReservationOnlineTopBarLink baseUrl={baseUrl} alwaysVisible />
            )}
            {!modulesLoading &&
            (isHorecaKassaPosScreenEnabled(moduleAccess) ||
              isRetailKassaPosScreenEnabled(moduleAccess, enabledModulesJson)) && (
            <>
              {isHorecaKassaPosScreenEnabled(moduleAccess) ? (
                <a
                  href={`${baseUrl}/kassa`}
                  className="touch-manipulation [-webkit-tap-highlight-color:transparent] flex shrink-0 items-center gap-2 rounded-xl bg-[#58CCFF] px-3 py-2 text-sm font-bold text-[#063042] shadow-md transition-colors hover:bg-[#47c6fe] no-underline"
                >
                  <span>{t('adminLayout.pos')}</span>
                </a>
              ) : null}
              {isRetailKassaPosScreenEnabled(moduleAccess, enabledModulesJson) ? (
                <Link
                  href={`${baseUrl}/retail-kassa`}
                  prefetch
                  className="touch-manipulation [-webkit-tap-highlight-color:transparent] flex shrink-0 items-center gap-2 rounded-xl bg-emerald-400 px-3 py-2 text-sm font-bold text-[#063042] shadow-md transition-colors hover:bg-emerald-300 no-underline"
                  onClick={() =>
                    openKlantschermBeforeRetailKassaNav(
                      `${baseUrl}/retail-kassa`,
                      params.tenant,
                      retailKlantschermBroadcastEnabled(
                        isRetailKassaPosScreenEnabled(moduleAccess, enabledModulesJson),
                        enabledModulesJson,
                      ),
                    )
                  }
                >
                  <span>{t('adminLayout.retailPos')}</span>
                </Link>
              ) : null}
            </>
          )}
          </div>

        <div className="flex min-w-0 items-center justify-center justify-self-center px-1">
          <span className="truncate text-center text-base font-bold tracking-normal !text-white sm:text-lg">
            {adminHeaderTitle}
          </span>
        </div>

        {/* Rechts: display knop + vergrendel + taal */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2 justify-self-end">
          {isAdminSubmenuEnabled(
            'sm_orders_display',
            params.tenant,
            moduleAccess,
            enabledModulesJson
          ) && (
            <Link
              href={`/shop/${params.tenant}/display`}
              className="flex items-center gap-1.5 px-3 py-2 bg-white/10 hover:bg-white/20 rounded-xl text-white text-sm font-bold transition-colors"
            >
              <span className="hidden sm:inline">{t('adminLayout.onlineDisplay')}</span>
            </Link>
          )}
          {showLockButton && (
            <LockButton
              tenant={params.tenant}
              afterLockHref={
                modulesLoading
                  ? `/shop/${params.tenant}/admin`
                  : getFirstAccessibleAdminPath(
                      params.tenant,
                      moduleAccess,
                      enabledModulesJson
                    )
              }
            />
          )}
          {azertyOskHeaderToggle && (
            <KassaAzertyOskHeaderToggle />
          )}
          <LanguageSelector />
        </div>
      </div>

      <OskLegacyFieldCleanup />
      <AdminWindowsOskSupport />
      {/* Hoofdinhoud — geen sidebar, volle breedte */}
      <main
        data-vysion-admin-scroll
        data-osk-scroll
        className={
          kassaHelpOpen
            ? 'z-0 min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain touch-manipulation [-webkit-overflow-scrolling:touch]'
            : 'fixed inset-x-0 bottom-0 top-14 z-0 overflow-x-hidden overflow-y-auto overscroll-y-contain touch-manipulation [-webkit-overflow-scrolling:touch]'
        }
      >
        <div
          className={`max-w-full p-4 md:p-6 ${
            isAdminDashboardRoot ? 'pb-0': 'pb-[max(6rem,env(safe-area-inset-bottom))]'
          }`}
        >
          <AdminReportPinShell
            tenant={params.tenant}
            adminPath={adminPath}
            baseUrl={baseUrl}
          >
            {children}
          </AdminReportPinShell>
        </div>
      </main>
    </div>
    </ReservationOwnerAlertProvider>
  )
}

function ReservationOnlineTopBarLink({
  baseUrl,
  alwaysVisible,
}: {
  baseUrl: string
  alwaysVisible?: boolean
}) {
  const { t } = useLanguage()
  const alert = useReservationOwnerAlert()
  const hasAlert = !!alert?.hasAlert
  if (!alwaysVisible && !hasAlert) return null

  const href = `${baseUrl}/reserveringen${hasAlert ? '?online=1' : ''}`

  return (
    <Link
      href={href}
      className={`touch-manipulation flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold text-white transition-colors no-underline sm:gap-2 ${
        hasAlert
          ? 'animate-pulse bg-red-600 shadow-lg ring-2 ring-red-400/80 hover:bg-red-700'
          : 'bg-[#075985] hover:bg-[#06496e]'
      }`}
    >
      <span>{t('reservationKassa.onlineReservationsBtn')}</span>
      {hasAlert && alert && alert.unseenCount > 0 && (
        <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-white px-1 text-xs font-bold text-red-600">
          {alert.unseenCount}
        </span>
      )}
    </Link>
  )
}

function adminPathForRedirectCompare(pathname: string): string {
  return pathname.split('?')[0].replace(/\/$/, '')
}

/**
 * Kassa-POS: geen blauw «Doorverwijzen…»-scherm — behoud audioscherm/kassa tijdens stille router.replace.
 */
function KassaPosSilentModuleRedirect({
  tenant,
  access,
  enabledModulesJson,
  redirectWhen,
  children,
}: {
  tenant: string
  access: Record<TenantModuleId, boolean>
  enabledModulesJson: Record<string, boolean> | null
  redirectWhen: boolean
  children: ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (!redirectWhen) return
    const dest = getFirstAccessibleAdminPath(tenant, access, enabledModulesJson)
    if (adminPathForRedirectCompare(pathname) === adminPathForRedirectCompare(dest)) return
    router.replace(dest)
  }, [redirectWhen, tenant, access, enabledModulesJson, pathname, router])

  return <>{children}</>
}

function RedirectToFirstAccessibleModule({
  tenant,
  access,
  enabledModulesJson,
}: {
  tenant: string
  access: Record<TenantModuleId, boolean>
  enabledModulesJson: Record<string, boolean> | null
}) {
  const router = useRouter()
  const { t } = useLanguage()
  useEffect(() => {
    router.replace(getFirstAccessibleAdminPath(tenant, access, enabledModulesJson))
  }, [tenant, router, access, enabledModulesJson])
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-gray-100 text-gray-600">
      <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
      <p className="text-sm">{t('adminLayout.loading')}</p>
    </div>
  )
}

function LockButton({ tenant, afterLockHref }: { tenant: string; afterLockHref: string }) {
  const router = useRouter()
  const { t } = useLanguage()
  const handleLock = () => {
    sessionStorage.removeItem(`vysion_pin_unlocked_${tenant}`)
    router.push(afterLockHref)
  }
  return (
    <button
      onClick={handleLock}
      className="flex items-center gap-1.5 px-3 py-2 bg-red-500 hover:bg-red-600 rounded-xl text-white text-sm font-bold transition-colors"
    >
      <span className="hidden sm:inline">{t('adminLayout.lock')}</span>
    </button>
  )
}

function LanguageSelector() {
  const [isOpen, setIsOpen] = useState(false)
  const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const { locale, setLocale, locales, localeNames } = useLanguage()

  const updateMenuPos = useCallback(() => {
    const el = triggerRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const rowPx = 40
    const menuHeight = locales.length * rowPx + 12
    const gap = 8
    const margin = 8
    let top = r.bottom + gap
    if (top + menuHeight > window.innerHeight - margin) {
      top = Math.max(margin, r.top - menuHeight - gap)
    }
    setMenuPos({ top, right: Math.max(margin, window.innerWidth - r.right) })
  }, [locales.length])

  useLayoutEffect(() => {
    if (!isOpen) return
    updateMenuPos()
    window.addEventListener('resize', updateMenuPos)
    window.addEventListener('scroll', updateMenuPos, true)
    return () => {
      window.removeEventListener('resize', updateMenuPos)
      window.removeEventListener('scroll', updateMenuPos, true)
    }
  }, [isOpen, updateMenuPos])

  useEffect(() => {
    if (!isOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [isOpen])

  const pickLocale = (langCode: Locale) => {
    setLocale(langCode)
    setIsOpen(false)
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        onClick={() => {
          setIsOpen((open) => {
            const next = !open
            if (next) updateMenuPos()
            return next
          })
        }}
        className="flex touch-manipulation items-center gap-1.5 px-3 py-2 bg-white/10 hover:bg-white/20 rounded-xl text-white text-sm font-bold transition-colors"
      >
        <LocaleFlagEmoji locale={locale} className="text-base text-white" />
        <svg className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-180': ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[249] touch-none bg-black/20"
              aria-hidden
              onPointerDown={(e) => {
                e.preventDefault()
                setIsOpen(false)
              }}
            />
            <div
              ref={menuRef}
              role="listbox"
              aria-label="Taal"
              className="fixed z-[250] min-w-[180px] overflow-hidden rounded-xl border bg-white shadow-xl py-1"
              style={{ top: menuPos.top, right: menuPos.right }}
            >
              {locales.map((langCode) => (
                <button
                  key={langCode}
                  type="button"
                  role="option"
                  aria-selected={locale === langCode}
                  onClick={(e) => {
                    e.stopPropagation()
                    pickLocale(langCode)
                  }}
                  className={`flex w-full touch-manipulation items-center gap-3 px-4 py-2 transition-colors hover:bg-gray-50 ${locale === langCode ? 'bg-blue-50 text-blue-600': 'text-gray-700'}`}
                >
                  <LocaleFlagEmoji locale={langCode} className="text-lg" />
                  <span className="text-sm">{localeNames[langCode]}</span>
                  {locale === langCode && (
                    <svg className="ml-auto h-4 w-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </button>
              ))}
            </div>
          </>,
          document.body,
        )}
    </>
  )
}
