'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { AdminHamburgerItemLabel } from '@/components/AdminHamburgerItemLabel'
import { useLanguage } from '@/i18n'
import { AccountMenuSessionBlock } from '@/components/AccountMenuSessionBlock'
import {
  buildHamburgerModules,
  filterHamburgerModulesForAccess,
} from '@/lib/admin-hamburger-modules'
import { useTenantModuleFlagsContext } from '@/lib/tenant-module-flags-context'
import { retailKlantschermBroadcastEnabled } from '@/lib/kassa-klantscherm-pos-gate'
import { isRetailKassaPosHref, openKlantschermBeforeRetailKassaNav } from '@/lib/open-klantscherm-popup'
import { isRetailKassaPosScreenEnabled } from '@/lib/tenant-modules'
import { KassaOwnerPinOverlay } from '@/components/kassa/KassaOwnerPinOverlay'
import { isSuperAdminLoggedIn } from '@/lib/auth-headers'

/**
 * Zelfde module-structuur als kassa; alleen modules die de tenant aan heeft staan.
 * Deelt module-flags met layout via TenantModuleFlagsProvider (één fetch).
 */
export function AdminHamburgerMenu({
  tenantSlug,
  requireOwnerPinToOpen = false,
}: {
  tenantSlug: string
  /** Lagoon kassa: menu pas na eigenaar-PIN (superadmin uitgezonderd). */
  requireOwnerPinToOpen?: boolean
}) {
  const { t } = useLanguage()
  const baseUrl = `/shop/${tenantSlug}/admin`
  const {
    moduleAccess,
    enabledModulesJson,
    featureLabelPrinting,
    loading,
  } = useTenantModuleFlagsContext()

  const filteredModules = useMemo(() => {
    const all = buildHamburgerModules(baseUrl, tenantSlug)
    if (loading) return []
    return filterHamburgerModulesForAccess(
      all,
      moduleAccess,
      featureLabelPrinting,
      enabledModulesJson,
    )
  }, [baseUrl, tenantSlug, loading, moduleAccess, featureLabelPrinting, enabledModulesJson])

  const [open, setOpen] = useState(false)
  const [subOpen, setSubOpen] = useState<string | null>(null)
  const [menuPinOpen, setMenuPinOpen] = useState(false)

  const closeAll = () => {
    setOpen(false)
    setSubOpen(null)
  }

  const retailKlantschermOn =
    !loading &&
    retailKlantschermBroadcastEnabled(
      isRetailKassaPosScreenEnabled(moduleAccess, enabledModulesJson),
      enabledModulesJson,
    )

  const onRetailKassaNav = (href: string) => {
    openKlantschermBeforeRetailKassaNav(href, tenantSlug, retailKlantschermOn)
    closeAll()
  }

  const activeMod = filteredModules.find((m) => m.rowKey === subOpen)

  return (
    <div className="relative z-[110] shrink-0">
      {(open || subOpen) && (
        <div className="fixed inset-0 z-[105]" aria-hidden onClick={closeAll} />
      )}
      <button
        type="button"
        disabled={loading}
        onClick={() => {
          if (loading) return
          if (open) {
            setSubOpen(null)
            setOpen(false)
            return
          }
          if (requireOwnerPinToOpen && !isSuperAdminLoggedIn()) {
            setMenuPinOpen(true)
            return
          }
          setSubOpen(null)
          setOpen(true)
        }}
        className={`flex min-h-[44px] min-w-[44px] items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold shadow-md transition-colors ${
          loading
            ? 'cursor-wait bg-gray-400 text-white/80'
            : open
              ? 'bg-gray-900 text-white'
              : 'bg-black text-white hover:bg-gray-800'
        }`}
        aria-expanded={open}
        aria-haspopup="true"
        aria-busy={loading}
      >
        <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
        </svg>
        <span className="max-w-[7rem] truncate sm:max-w-none">{t('adminLayout.menu')}</span>
      </button>

      {open && !loading && (
        <div className="absolute left-0 top-full z-[120] mt-1 flex max-w-none">
          <div
            className="max-h-[85vh] max-w-none shrink-0 overflow-y-auto rounded-2xl border border-gray-100 bg-white shadow-2xl"
            style={{ width: 240, maxWidth: 'none'}}
          >
            <div className="sticky top-0 rounded-t-2xl bg-[#1e293b] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white">
              {t('adminLayout.menu')}
            </div>
            {filteredModules.map((mod) => (
              <div key={mod.rowKey} className="border-b border-gray-100 last:border-0">
                <div
                  className={`flex w-full items-stretch transition-colors ${
                    subOpen === mod.rowKey ? 'bg-blue-50': 'hover:bg-gray-50'
                  }`}
                >
                  {mod.entryHref ? (
                    <Link
                      href={mod.entryHref}
                      prefetch={false}
                      onClick={() =>
                        mod.entryHref && isRetailKassaPosHref(mod.entryHref, tenantSlug)
                          ? onRetailKassaNav(mod.entryHref)
                          : closeAll()
                      }
                      className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 no-underline"
                    >
                      <span className="text-sm font-semibold text-gray-700">
                        {mod.labelKey ? t(mod.labelKey) : mod.label}
                      </span>
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSubOpen(subOpen === mod.rowKey ? null : mod.rowKey)}
                      className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left"
                    >
                      <span className="text-sm font-semibold text-gray-700">
                        {mod.labelKey ? t(mod.labelKey) : mod.label}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={t('adminLayout.menu')}
                    onClick={() => setSubOpen(subOpen === mod.rowKey ? null : mod.rowKey)}
                    className="flex shrink-0 items-center px-3 py-3 text-gray-400 hover:text-gray-600"
                  >
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                </div>
              </div>
            ))}
            <AccountMenuSessionBlock tenantSlug={tenantSlug} onClose={closeAll} />
          </div>

          {open && subOpen && activeMod && (
            <div
              className="ml-2 max-h-[85vh] max-w-none shrink-0 self-start overflow-y-auto rounded-2xl border border-gray-100 bg-white shadow-2xl"
              style={{ width: 220, maxWidth: 'none'}}
            >
              <div className="sticky top-0 flex items-center gap-2 rounded-t-2xl bg-[#1e293b] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white">
                {activeMod.labelKey ? t(activeMod.labelKey) : activeMod.label}
              </div>
              {activeMod.items.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  prefetch={item.href === baseUrl ? false : undefined}
                  onClick={() =>
                    isRetailKassaPosHref(item.href, tenantSlug)
                      ? onRetailKassaNav(item.href)
                      : closeAll()
                  }
                  className="flex items-center gap-3 border-b border-gray-100 px-4 py-3 text-sm text-gray-700 transition-colors hover:bg-blue-50"
                >
                  <AdminHamburgerItemLabel item={item} />
                </Link>
              ))}
              {activeMod.rowKey === 'account' && (
                <AccountMenuSessionBlock tenantSlug={tenantSlug} onClose={closeAll} />
              )}
            </div>
          )}
        </div>
      )}
      <KassaOwnerPinOverlay
        open={menuPinOpen}
        tenant={tenantSlug}
        title={t('pinGate.ownerPinTitle')}
        onCancel={() => setMenuPinOpen(false)}
        onVerified={() => {
          setMenuPinOpen(false)
          setSubOpen(null)
          setOpen(true)
        }}
      />
    </div>
  )
}
