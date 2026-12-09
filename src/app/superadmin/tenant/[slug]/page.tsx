'use client'

import { useState, useEffect, useCallback } from 'react'
import { motion } from 'framer-motion'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { authFetch } from '@/lib/auth-headers'
import { isAdminTenant } from '@/lib/protected-tenants'
import {
  TENANT_MODULE_IDS,
  TENANT_MODULE_LABELS,
  type TenantModuleId,
  mergeEnabledModulesFromDb,
  getStarterEnabledModulesRecord,
  parseEnabledModulesJson,
} from '@/lib/tenant-modules'
import { isMissingPostTrialModulesColumnError } from '@/lib/supabase-post-trial-column'
import { mirrorSuperadminSessionFromCookieToLocalStorage } from '@/lib/superadmin-cookies'
import { useAdminConfirm } from '@/hooks/useAdminConfirm'
interface TenantDetails {
  id: string
  tenant_slug: string
  business_name: string
  email: string
  phone: string
  address: string
  postal_code: string
  city: string
  country: string
  btw_number: string
  created_at: string
}

interface TenantsCoreRow {
  slug: string
  plan: string
  enabled_modules: Record<string, boolean> | null
  post_trial_modules_confirmed?: boolean | null
}

export default function TenantDetailPage() {
  const router = useRouter()
  const params = useParams()
  const slug = params.slug as string
  const superadminConfirmT = useCallback((key: string) => {
    if (key === 'adminPages.common.confirm') return 'Bevestigen'
    if (key === 'adminPages.common.cancel') return 'Annuleren'
    return key
  }, [])
  const { ask, ConfirmModal } = useAdminConfirm(superadminConfirmT)

  const [loading, setLoading] = useState(true)
  const [tenant, setTenant] = useState<TenantDetails | null>(null)
  const [tenantsCore, setTenantsCore] = useState<TenantsCoreRow | null>(null)
  const [modulesFullAccess, setModulesFullAccess] = useState(true)
  const [moduleToggles, setModuleToggles] = useState<Record<TenantModuleId, boolean>>(
    () => mergeEnabledModulesFromDb(null, true)
  )
  const [savingModules, setSavingModules] = useState(false)
  useEffect(() => {
    checkAuth()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function checkAuth() {
    mirrorSuperadminSessionFromCookieToLocalStorage()
    const adminId = localStorage.getItem('superadmin_id')
    if (!adminId) {
      router.push('/superadmin/login')
      return
    }
    await loadData()
  }

  async function loadData() {
    // Load tenant
    const { data: tenantData } = await supabase
      .from('tenant_settings')
      .select('*')
      .eq('tenant_slug', slug)
      .single()

    if (tenantData) {
      setTenant(tenantData)
    }

    let { data: coreRow, error: coreErr } = await supabase
      .from('tenants')
      .select('slug, plan, enabled_modules, post_trial_modules_confirmed')
      .eq('slug', slug)
      .maybeSingle()

    if (coreErr && isMissingPostTrialModulesColumnError(coreErr)) {
      const r2 = await supabase
        .from('tenants')
        .select('slug, plan, enabled_modules')
        .eq('slug', slug)
        .maybeSingle()
      coreRow = r2.data
        ? ({ ...r2.data, post_trial_modules_confirmed: true } satisfies TenantsCoreRow)
        : null
      coreErr = r2.error
    }

    if (coreRow) {
      const row = coreRow as TenantsCoreRow
      setTenantsCore(row)
      const em = row.enabled_modules as unknown
      const ptOk = row.post_trial_modules_confirmed !== false
      const isFull = em == null && ptOk
      setModulesFullAccess(isFull)
      setModuleToggles(mergeEnabledModulesFromDb(em, ptOk))
    } else {
      setTenantsCore(null)
      setModulesFullAccess(true)
      setModuleToggles(mergeEnabledModulesFromDb(null, true))
    }

    setLoading(false)
  }

  async function handleSaveModules() {
    setSavingModules(true)
    let enabledModules: Record<string, boolean> | null
    if (modulesFullAccess) {
      enabledModules = null
    } else {
      const { data: cur } = await supabase
        .from('tenants')
        .select('enabled_modules')
        .eq('slug', slug)
        .maybeSingle()
      const prev = parseEnabledModulesJson(cur?.enabled_modules) ?? {}
      const merged: Record<string, boolean> = { ...prev }
      for (const id of TENANT_MODULE_IDS) {
        merged[id] = !!moduleToggles[id]
      }
      enabledModules = merged
    }

    const res = await authFetch('/api/superadmin/tenants', {
      method: 'POST',
      body: JSON.stringify({
        action: 'update_modules',
        slug,
        enabledModules,
        postTrialConfirmed: true,
      }),
    })
    const json = await res.json().catch(() => ({}))
    setSavingModules(false)
    if (!res.ok) {
      alert('Modules opslaan mislukt: '+ (json?.error || `HTTP ${res.status}`))
      return
    }
    await loadData()
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
          className="w-12 h-12 border-4 border-orange-500 border-t-transparent rounded-full"
        />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-900">
      <ConfirmModal />
      {/* Header */}
      <header className="bg-slate-800 border-b border-slate-700 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link
              href="/superadmin"
              className="text-slate-400 hover:text-white transition-colors"
            >
              ← Terug
            </Link>
            <div>
              <h1 className="text-xl font-bold text-white">{tenant?.business_name || slug}</h1>
              <code className="text-orange-400 text-sm">{slug}</code>
              <p className="text-indigo-300/90 text-xs mt-1.5 font-medium">
                Gebruik de knop Modules voor de schuifschakelaar-pagina, of scroll hieronder voor het klassieke
                overzicht.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 justify-end">
            <Link
              href={`/superadmin/tenant/${slug}/modules`}
              className="px-4 py-2 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl transition-colors font-semibold shrink-0"
            >
               Modules
            </Link>
            <Link
              href={`/shop/${slug}`}
              target="_blank"
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-xl transition-colors shrink-0"
            >
              Bekijk Shop
            </Link>
            <Link
              href={`/api/auth/superadmin-tenant-entry?slug=${encodeURIComponent(slug)}&path=${encodeURIComponent('/admin')}`}
              target="_blank"
              title="Subdomein klantadmin — geen zaak-login"
              className="px-4 py-2 bg-green-500 hover:bg-green-600 text-white rounded-xl transition-colors font-medium shrink-0"
            >
               Beheer Klant
            </Link>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-8">
        <section
            id="modules"
            className="bg-slate-800 rounded-2xl p-6 border-2 border-indigo-500/40 mb-8 scroll-mt-28 shadow-lg shadow-indigo-950/20"
          >
            <h2 className="text-xl font-bold text-white mb-2">Modules (klantportaal)</h2>
            {isAdminTenant(slug) && (
              <p className="text-amber-400/90 text-sm mb-4 border border-amber-500/30 rounded-xl p-3 bg-amber-500/5">
                Dit is een platform-admin tenant (MAIN). In het klantportaal krijgen die automatisch
                altijd alle modules; je kunt hier tóch preset bewaren voor later of voor tests.
              </p>
            )}
            <p className="text-slate-400 text-sm mb-6">
              <strong className="text-slate-300">Volledig pakket:</strong> alle modules.{' '}
              <strong className="text-slate-300">Aangepast:</strong> elke module (ook kassa, instellingen,
              account) kun je uit zetten — ongeacht Pro of starter.
            </p>

            <div className="flex flex-wrap gap-4 mb-6">
              <label className="flex items-center gap-2 text-white cursor-pointer">
                <input
                  type="radio"
                  name="modpack"
                  checked={modulesFullAccess}
                  onChange={() => {
                    setModulesFullAccess(true)
                    setModuleToggles(mergeEnabledModulesFromDb(null, true))
                  }}
                  className="w-4 h-4"
                />
                Volledig pakket
              </label>
              <label className="flex items-center gap-2 text-white cursor-pointer">
                <input
                  type="radio"
                  name="modpack"
                  checked={!modulesFullAccess}
                  onChange={() => {
                    setModulesFullAccess(false)
                    if (tenantsCore?.enabled_modules == null) {
                      setModuleToggles(
                        mergeEnabledModulesFromDb(
                          null,
                          tenantsCore?.post_trial_modules_confirmed !== false
                        )
                      )
                    }
                  }}
                  className="w-4 h-4"
                />
                Aangepast
              </label>
            </div>

            {!modulesFullAccess && (
              <div className="grid sm:grid-cols-2 gap-3 mb-6">
                {TENANT_MODULE_IDS.map((id) => (
                  <label
                    key={id}
                    className="flex items-start gap-3 p-3 rounded-xl border border-slate-600 bg-slate-900/30"
                  >
                    <input
                      type="checkbox"
                      className="mt-1 w-4 h-4"
                      checked={!!moduleToggles[id]}
                      onChange={(e) =>
                        setModuleToggles((prev) => ({ ...prev, [id]: e.target.checked }))
                      }
                    />
                    <span className="text-sm text-slate-200">{TENANT_MODULE_LABELS[id]}</span>
                  </label>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleSaveModules}
                disabled={savingModules}
                className="px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-medium disabled:opacity-50"
              >
                {savingModules ? 'Opslaan…': 'Modules opslaan'}
              </button>
              {!modulesFullAccess && (
                <button
                  type="button"
                  onClick={() => setModuleToggles(getStarterEnabledModulesRecord())}
                  className="px-5 py-2.5 bg-slate-700 hover:bg-slate-600 text-white rounded-xl text-sm"
                >
                  Template: starter-pakket
                </button>
              )}
            </div>
          </section>

        <div className="grid lg:grid-cols-2 gap-8">
          {/* Tenant Info */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-slate-800 rounded-2xl p-6 border border-slate-700"
          >
            <h2 className="text-xl font-bold text-white mb-6">Bedrijfsgegevens</h2>
            <div className="space-y-4">
              <div>
                <p className="text-slate-400 text-sm">Bedrijfsnaam</p>
                <p className="text-white font-medium">{tenant?.business_name || '-'}</p>
              </div>
              <div>
                <p className="text-slate-400 text-sm">Email</p>
                <p className="text-white font-medium">{tenant?.email || '-'}</p>
              </div>
              <div>
                <p className="text-slate-400 text-sm">Telefoon</p>
                <p className="text-white font-medium">{tenant?.phone || '-'}</p>
              </div>
              <div>
                <p className="text-slate-400 text-sm">Adres</p>
                <p className="text-white font-medium">
                  {tenant?.address || '-'}
                  {tenant?.postal_code && `, ${tenant.postal_code}`}
                  {tenant?.city && ` ${tenant.city}`}
                </p>
              </div>
              <div>
                <p className="text-slate-400 text-sm">BTW Nummer</p>
                <p className="text-white font-medium">{tenant?.btw_number || '-'}</p>
              </div>
              <div>
                <p className="text-slate-400 text-sm">Aangemaakt op</p>
                <p className="text-white font-medium">
                  {tenant?.created_at ? new Date(tenant.created_at).toLocaleDateString('nl-BE') : '-'}
                </p>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-slate-800 rounded-2xl p-6 border border-slate-700"
          >
            <h2 className="text-xl font-bold text-white mb-6">Licentie</h2>
            <div className="space-y-4">
              <div>
                <p className="text-slate-400 text-sm">Plan in platform</p>
                <p className="text-2xl font-bold text-white">
                  {isAdminTenant(slug) ? 'Pro (platform)' : 'Pro'}
                </p>
              </div>
              <div className="bg-slate-700/50 border border-slate-600 rounded-xl p-4 text-slate-300 text-sm leading-relaxed">
                Facturatie en betaling lopen via bank — niet via Stripe of het admin-scherm. Toegang
                blokkeer je op de superadmin-lijst met <strong className="text-white">Blokkeren</strong>.
                DB-plan:{' '}
                <code className="text-orange-300">{tenantsCore?.plan ?? 'pro'}</code>.
              </div>
            </div>
          </motion.div>
        </div>

      </div>
    </div>
  )
}
