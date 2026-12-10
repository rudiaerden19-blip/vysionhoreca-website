'use client'

import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { authFetch } from '@/lib/auth-headers'
import {
  isProtectedTenant,
  isAdminTenant,
  isDemoTenant,
  isInternalPlatformTenant,
} from '@/lib/protected-tenants'
import { clearSuperadminSessionCookies, mirrorSuperadminSessionFromCookieToLocalStorage } from '@/lib/superadmin-cookies'
import { useAdminConfirm } from '@/hooks/useAdminConfirm'
import { isMissingPostTrialModulesColumnError } from '@/lib/supabase-post-trial-column'
import { SuperadminProductLineBadges } from '@/components/superadmin/SuperadminProductLineBadges'

interface Tenant {
  id: string
  tenant_slug: string
  business_name: string
  email: string
  phone: string
  created_at: string
  is_blocked?: boolean
}

interface PlatformStats {
  totalTenants: number
  activeTenants: number
  totalOrders: number
  totalRevenue: number
}

export default function SuperAdminDashboard() {
  const router = useRouter()
  const superadminConfirmT = useCallback((key: string) => {
    if (key === 'adminPages.common.confirm') return 'Bevestigen'
    if (key === 'adminPages.common.cancel') return 'Annuleren'
    return key
  }, [])
  const { ask, ConfirmModal } = useAdminConfirm(superadminConfirmT)
  const [loading, setLoading] = useState(true)
  const [adminName, setAdminName] = useState('')
  const [tenants, setTenants] = useState<Tenant[]>([])
  const [stats, setStats] = useState<PlatformStats>({
    totalTenants: 0,
    activeTenants: 0,
    totalOrders: 0,
    totalRevenue: 0,
  })
  const [searchQuery, setSearchQuery] = useState('')
  const [showNewTenantModal, setShowNewTenantModal] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState<Tenant | null>(null)
  const [newTenant, setNewTenant] = useState({
    tenant_slug: '',
    business_name: '',
    email: '',
    phone: '',
  })
  const [saving, setSaving] = useState(false)
  const [tenantCoreBySlug, setTenantCoreBySlug] = useState<
    Record<
      string,
      {
        enabled_modules: unknown
        post_trial_modules_confirmed?: boolean | null
        plan?: string | null
        is_blocked?: boolean
      }
    >
  >({})

  useEffect(() => {
    checkAuth()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Service worker: nieuwe sw.js ophalen (superadmin wordt niet meer gecached — oudere deploys toonden ontbrekende knoppen)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker'in navigator)) return
    navigator.serviceWorker.getRegistration().then((reg) => reg?.update()).catch(() => {})
  }, [])

  async function checkAuth() {
    mirrorSuperadminSessionFromCookieToLocalStorage()
    const adminId = localStorage.getItem('superadmin_id')
    const name = localStorage.getItem('superadmin_name')
    
    if (!adminId) {
      router.push('/superadmin/login')
      return
    }

    setAdminName(name || 'Admin')
    await loadData()
  }

  async function loadData() {
    // Load all tenants
    const { data: tenantsData } = await supabase
      .from('tenant_settings')
      .select('*')
      .order('created_at', { ascending: false })

    let coreRes = await supabase
      .from('tenants')
      .select('slug, enabled_modules, post_trial_modules_confirmed, plan, is_blocked')
    if (coreRes.error && isMissingPostTrialModulesColumnError(coreRes.error)) {
      coreRes = await supabase
        .from('tenants')
        .select('slug, enabled_modules, plan, is_blocked')
    }

    const coreMap: typeof tenantCoreBySlug = {}
    if (coreRes.data) {
      for (const row of coreRes.data) {
        const slug = String((row as { slug: string }).slug)
        coreMap[slug] = {
          enabled_modules: (row as { enabled_modules: unknown }).enabled_modules,
          post_trial_modules_confirmed:
            'post_trial_modules_confirmed' in row
              ? (row as { post_trial_modules_confirmed?: boolean | null }).post_trial_modules_confirmed
              : true,
          plan: (row as { plan?: string | null }).plan ?? 'pro',
          is_blocked: !!(row as { is_blocked?: boolean }).is_blocked,
        }
      }
      setTenantCoreBySlug(coreMap)
    }

    if (tenantsData) {
      setTenants(
        tenantsData.map((t: Tenant) => ({
          ...t,
          is_blocked: coreMap[t.tenant_slug]?.is_blocked ?? false,
        }))
      )
    }

    // Load orders for stats
    const { data: ordersData } = await supabase
      .from('orders')
      .select('total, created_at')

    const totalOrders = ordersData?.length || 0
    const totalRevenue = ordersData?.reduce((sum, o) => sum + (o.total || 0), 0) || 0

    // Calculate stats — eigen demos/MAIN/admin nooit als klantzaak
    const customerTenants =
      tenantsData?.filter((t) => !isInternalPlatformTenant(t.tenant_slug)) || []
    const activeCustomers = customerTenants.filter(
      (t) => !(coreMap[t.tenant_slug]?.is_blocked ?? false)
    )

    setStats({
      totalTenants: customerTenants.length,
      activeTenants: activeCustomers.length,
      totalOrders,
      totalRevenue,
    })

    setLoading(false)
  }

  const handleLogout = () => {
    localStorage.removeItem('superadmin_id')
    localStorage.removeItem('superadmin_email')
    localStorage.removeItem('superadmin_name')
    localStorage.removeItem('superadmin_session_token')
    clearSuperadminSessionCookies()
    router.push('/superadmin/login')
  }

  const handleCreateTenant = async () => {
    if (!newTenant.tenant_slug || !newTenant.business_name) {
      alert('Vul minimaal slug en bedrijfsnaam in')
      return
    }

    setSaving(true)
    try {
      const res = await authFetch('/api/superadmin/tenants', {
        method: 'POST',
        body: JSON.stringify({
          action: 'create',
          tenant: {
            tenant_slug: newTenant.tenant_slug,
            business_name: newTenant.business_name,
            email: newTenant.email || '',
            phone: newTenant.phone || '',
          },
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        alert('Fout bij aanmaken: '+ (json?.error || `HTTP ${res.status}`))
        setSaving(false)
        return
      }
    } catch (e) {
      alert('Netwerkfout bij aanmaken: '+ (e instanceof Error ? e.message : String(e)))
      setSaving(false)
      return
    }

    setNewTenant({ tenant_slug: '', business_name: '', email: '', phone: ''})
    setShowNewTenantModal(false)
    setSaving(false)
    await loadData()
  }

  const handleBlockTenant = async (tenant: Tenant) => {
    const isBlocked = tenant.is_blocked
    const confirmMsg = isBlocked
      ? `Weet je zeker dat je ${tenant.business_name} wilt deblokkeren?`
      : `Weet je zeker dat je ${tenant.business_name} wilt blokkeren? De shop wordt ontoegankelijk.`

    if (!(await ask(confirmMsg))) return

    const res = await authFetch('/api/superadmin/tenants', {
      method: 'POST',
      body: JSON.stringify({
        action: 'block',
        slug: tenant.tenant_slug,
        isBlocked: !isBlocked,
        tenantSettingsId: tenant.id,
      }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      alert('Fout: '+ (json?.error || `HTTP ${res.status}`))
      return
    }
    await loadData()
  }

  const handleDeleteTenant = async (tenant: Tenant) => {
    setSaving(true)
    try {
      const res = await authFetch('/api/superadmin/tenants', {
        method: 'POST',
        body: JSON.stringify({
          action: 'delete',
          slug: tenant.tenant_slug,
          tenantSettingsId: tenant.id,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        alert('Verwijderen mislukt: '+ (json?.error || `HTTP ${res.status}`))
        setSaving(false)
        return
      }
      if (Array.isArray(json?.errors) && json.errors.length > 0) {
        console.warn('[superadmin] cascade-delete partials:', json.errors)
      }
    } catch (e) {
      alert('Netwerkfout bij verwijderen: '+ (e instanceof Error ? e.message : String(e)))
      setSaving(false)
      return
    }

    setShowDeleteModal(null)
    setSaving(false)
    await loadData()
  }

  const getPlanColor = (plan: string) => {
    switch (plan) {
      case 'pro': return 'bg-purple-100 text-purple-700'
      case 'standaard': return 'bg-orange-100 text-orange-700'
      case 'starter': return 'bg-gray-100 text-gray-700'
      default: return 'bg-gray-100 text-gray-700'
    }
  }

  const filteredTenants = tenants
    .filter(
      (t) =>
        t.business_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.tenant_slug?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.email?.toLowerCase().includes(searchQuery.toLowerCase())
    )
    .sort((a, b) => {
      const blockedA = a.is_blocked ? 1 : 0
      const blockedB = b.is_blocked ? 1 : 0
      if (blockedB !== blockedA) return blockedB - blockedA
      return 0
    })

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
            <div className="w-10 h-10 bg-gradient-to-r from-orange-500 to-amber-500 rounded-xl flex items-center justify-center">
              <span className="text-xl"></span>
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">Vysion Super Admin</h1>
              <p className="text-slate-400 text-sm">Welkom, {adminName}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowNewTenantModal(true)}
              className="px-4 py-2 bg-green-500 hover:bg-green-600 text-white rounded-xl transition-colors"
            >
               Nieuwe Tenant
            </button>
            <Link
              href="/superadmin/analytics"
              className="px-4 py-2 bg-purple-500 hover:bg-purple-600 text-white rounded-xl transition-colors"
            >
               Analytics
            </Link>
            <Link
              href="/superadmin/kassa-layout-lab"
              className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl transition-colors"
            >
              Kassa layout-lab
            </Link>
            <Link
              href="/superadmin/kassa-layout-lab#lab-frame-15"
              className="px-4 py-2 bg-teal-500 hover:bg-teal-400 text-[#063042] font-semibold rounded-xl transition-colors"
            >
              15″ 1366×768
            </Link>
            <Link
              href="/superadmin/kassa-layout-lab#lab-frame-15-fhd"
              className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold rounded-xl transition-colors"
            >
              15″ FHD 1920×1080
            </Link>
            <Link
              href="/superadmin/kassa-profiel-studio"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl transition-colors"
            >
              Kassa profiel studio
            </Link>
            <button
              onClick={handleLogout}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-xl transition-colors"
            >
              Uitloggen
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-gradient-to-br from-orange-500 to-amber-600 rounded-2xl p-6 border border-orange-400/60 shadow-lg shadow-orange-950/25"
          >
            <p className="text-white/85 text-sm">Zaken</p>
            <p className="text-3xl font-bold text-white mt-1">{stats.totalTenants}</p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-gradient-to-br from-orange-500 to-amber-600 rounded-2xl p-6 border border-orange-400/60 shadow-lg shadow-orange-950/25"
          >
            <p className="text-white/85 text-sm">Actief</p>
            <p className="text-3xl font-bold text-white mt-1">{stats.activeTenants}</p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-slate-800 rounded-2xl p-6 border border-slate-700"
          >
            <p className="text-slate-400 text-sm">Totaal Orders</p>
            <p className="text-3xl font-bold text-white mt-1">{stats.totalOrders}</p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="bg-slate-800 rounded-2xl p-6 border border-slate-700"
          >
            <p className="text-slate-400 text-sm">Platform Omzet</p>
            <p className="text-3xl font-bold text-white mt-1">€{stats.totalRevenue.toFixed(0)}</p>
          </motion.div>
        </div>

        <div className="mb-6 rounded-xl border border-slate-600 bg-slate-800/80 px-4 py-3 text-slate-300 text-sm">
          Per tenant één <strong className="text-orange-400"> Modules</strong>-knop bij{' '}
          <strong>Acties</strong>. Oude scherm? <kbd className="px-1 bg-slate-900 rounded text-xs">Cmd+Shift+R</kbd> /{' '}
          <kbd className="px-1 bg-slate-900 rounded text-xs">Ctrl+Shift+R</kbd>.
        </div>

        {/* Search */}
        <div className="mb-6">
          <input
            type="text"
            placeholder=" Zoek tenant..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full max-w-md px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-white placeholder-slate-400 focus:ring-2 focus:ring-orange-500 focus:border-transparent"
          />
        </div>

        {/* Tenants Table */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-slate-800 rounded-2xl border border-slate-700 overflow-hidden"
        >
          <div className="p-6 border-b border-slate-700">
            <h2 className="text-xl font-bold text-white">Alle Tenants ({filteredTenants.length})</h2>
            <p className="text-slate-400 text-sm mt-2">
              Kolom Software: Kassa, Reserveringen en Online (groen = aan). Detail via Modules.
            </p>
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-700/50">
                <tr>
                  <th className="px-6 py-4 text-left text-sm font-medium text-slate-300">Bedrijf</th>
                  <th className="px-6 py-4 text-left text-sm font-medium text-slate-300">Slug</th>
                  <th className="px-6 py-4 text-left text-sm font-medium text-slate-300">Plan</th>
                  <th className="px-6 py-4 text-left text-sm font-medium text-slate-300">Software</th>
                  <th className="px-6 py-4 text-left text-sm font-medium text-slate-300">Toegang</th>
                  <th className="px-6 py-4 text-left text-sm font-medium text-slate-300">Aangemaakt</th>
                  <th className="px-6 py-4 text-left text-sm font-medium text-slate-300">Acties</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700">
                {filteredTenants.map((tenant) => {
                  const core = tenantCoreBySlug[tenant.tenant_slug]
                  const plan = isAdminTenant(tenant.tenant_slug)
                    ? 'pro'
                    : (core?.plan || 'pro').toLowerCase()
                  return (
                    <tr key={tenant.id} className={`transition-colors ${tenant.is_blocked ? 'opacity-50': ''} ${
                      isDemoTenant(tenant.tenant_slug)
                        ? 'bg-blue-500/10 hover:bg-blue-500/20 border-l-4 border-blue-500'
                        : isAdminTenant(tenant.tenant_slug)
                          ? 'bg-purple-500/10 hover:bg-purple-500/20 border-l-4 border-purple-500'
                          : tenant.is_blocked
                            ? 'bg-red-500/10 hover:bg-red-500/20 border-l-4 border-red-500'
                            : 'bg-green-500/10 hover:bg-green-500/20 border-l-4 border-green-500'
                    }`}>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          {tenant.is_blocked && <span className="text-red-500"></span>}
                          {isDemoTenant(tenant.tenant_slug) && <span className="text-blue-400"></span>}
                          {isProtectedTenant(tenant.tenant_slug) && !isDemoTenant(tenant.tenant_slug) && <span className="text-yellow-500"></span>}
                          <div>
                            <p className="font-medium text-white flex items-center gap-2">
                              {tenant.business_name || 'Geen naam'}
                              {isDemoTenant(tenant.tenant_slug) && (
                                <span className="text-xs bg-blue-500/20 text-blue-400 px-2 py-0.5 rounded-full">DEMO</span>
                              )}
                              {isProtectedTenant(tenant.tenant_slug) && !isDemoTenant(tenant.tenant_slug) && (
                                <span className="text-xs bg-yellow-500/20 text-yellow-400 px-2 py-0.5 rounded-full">MAIN</span>
                              )}
                            </p>
                            <p className="text-sm text-slate-400">{tenant.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <code className="text-orange-400 bg-slate-700 px-2 py-1 rounded text-sm">
                          {tenant.tenant_slug}
                        </code>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-3 py-1 rounded-full text-xs font-medium ${getPlanColor(plan)}`}>
                          {plan === 'pro' || plan === 'premium' ? 'Pro' : plan}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <SuperadminProductLineBadges
                          tenantSlug={tenant.tenant_slug}
                          enabledModulesRaw={core?.enabled_modules ?? null}
                          postTrialModulesConfirmed={core?.post_trial_modules_confirmed}
                          tenantPlan={plan}
                        />
                      </td>
                      <td className="px-6 py-4">
                        {isInternalPlatformTenant(tenant.tenant_slug) ? (
                          <span
                            className={`px-3 py-1 rounded-lg text-xs font-medium ${
                              isDemoTenant(tenant.tenant_slug)
                                ? 'bg-blue-500 text-white'
                                : 'bg-purple-500 text-white'
                            }`}
                          >
                            {isDemoTenant(tenant.tenant_slug) ? 'Demo' : 'Admin'}
                          </span>
                        ) : (
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-medium ${
                              tenant.is_blocked
                                ? 'bg-red-500/20 text-red-300'
                                : 'bg-green-500/20 text-green-300'
                            }`}
                          >
                            {tenant.is_blocked ? 'Geblokkeerd' : 'Actief'}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-slate-400 text-sm">
                        {tenant.created_at ? new Date(tenant.created_at).toLocaleDateString('nl-BE') : '-'}
                      </td>
                      <td className="px-6 py-4 align-top">
                        <div className="flex flex-col gap-2 min-w-[160px]">
                          <div className="flex flex-wrap gap-1.5 items-center">
                            <Link
                              href={`/superadmin/tenant/${tenant.tenant_slug}/modules`}
                              className="px-2.5 py-1.5 bg-orange-500 hover:bg-orange-400 text-white rounded-lg text-xs font-semibold whitespace-nowrap"
                            >
                               Modules
                            </Link>
                            <Link
                              href={`/api/auth/superadmin-tenant-entry?slug=${encodeURIComponent(tenant.tenant_slug)}&path=${encodeURIComponent('/admin')}`}
                              target="_blank"
                              title="Opent de klant-site (subdomein); geen zaak-wachtwoord"
                              className="px-2.5 py-1.5 bg-green-500 hover:bg-green-600 text-white rounded-lg text-xs font-medium whitespace-nowrap shrink-0"
                            >
                               Beheer
                            </Link>
                            <Link
                              href={`/superadmin/tenant/${tenant.tenant_slug}`}
                              className="px-2.5 py-1.5 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-xs whitespace-nowrap shrink-0"
                            >
                              Details
                            </Link>
                          </div>
                          <div className="flex flex-wrap gap-2 items-center">
                            {!isProtectedTenant(tenant.tenant_slug) && (
                              <>
                                <button
                                  onClick={() => handleBlockTenant(tenant)}
                                  className={`px-3 py-1 rounded-lg text-sm transition-colors ${
                                    tenant.is_blocked
                                      ? 'bg-green-500/20 text-green-400 hover:bg-green-500/30'
                                      : 'bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30'
                                  }`}
                                >
                                  {tenant.is_blocked ? 'Deblokkeren': 'Blokkeren'}
                                </button>
                                <button
                                  onClick={() => setShowDeleteModal(tenant)}
                                  className="px-3 py-1 bg-red-500/20 text-red-400 hover:bg-red-500/30 rounded-lg text-sm transition-colors"
                                >
                                   Verwijderen
                                </button>
                              </>
                            )}
                            {isProtectedTenant(tenant.tenant_slug) && (
                              <span className="px-3 py-1 bg-slate-700 text-slate-400 rounded-lg text-sm">
                                 Beschermd
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {filteredTenants.length === 0 && (
            <div className="p-12 text-center">
              <span className="text-4xl mb-4 block"></span>
              <p className="text-slate-400">Geen tenants gevonden</p>
            </div>
          )}
        </motion.div>
      </div>

      {/* New Tenant Modal */}
      <AnimatePresence>
        {showNewTenantModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
            onClick={() => setShowNewTenantModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-800 rounded-2xl p-6 max-w-md w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-xl font-bold text-white mb-6"> Nieuwe Tenant Aanmaken</h2>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">Slug (URL) *</label>
                  <input
                    type="text"
                    value={newTenant.tenant_slug}
                    onChange={(e) => setNewTenant({ ...newTenant, tenant_slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })}
                    className="w-full px-4 py-3 bg-slate-700 border border-slate-600 rounded-xl text-white"
                    placeholder="mijn-frituur"
                  />
                  <p className="text-xs text-slate-400 mt-1">Wordt: <span className="text-orange-400 font-medium">{newTenant.tenant_slug || 'mijn-frituur'}.ordervysion.com</span></p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">Bedrijfsnaam *</label>
                  <input
                    type="text"
                    value={newTenant.business_name}
                    onChange={(e) => setNewTenant({ ...newTenant, business_name: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-700 border border-slate-600 rounded-xl text-white"
                    placeholder="Frituur Nolim"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">Email</label>
                  <input
                    type="email"
                    value={newTenant.email}
                    onChange={(e) => setNewTenant({ ...newTenant, email: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-700 border border-slate-600 rounded-xl text-white"
                    placeholder="info@frituur.be"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">Telefoon</label>
                  <input
                    type="tel"
                    value={newTenant.phone}
                    onChange={(e) => setNewTenant({ ...newTenant, phone: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-700 border border-slate-600 rounded-xl text-white"
                    placeholder="+32 123 45 67 89"
                  />
                </div>
              </div>

              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setShowNewTenantModal(false)}
                  className="flex-1 px-4 py-3 bg-slate-700 hover:bg-slate-600 text-white rounded-xl transition-colors"
                >
                  Annuleren
                </button>
                <button
                  onClick={handleCreateTenant}
                  disabled={saving || !newTenant.tenant_slug || !newTenant.business_name}
                  className="flex-1 px-4 py-3 bg-green-500 hover:bg-green-600 text-white rounded-xl font-medium transition-colors disabled:opacity-50"
                >
                  {saving ? 'Aanmaken...': 'Aanmaken'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {showDeleteModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
            onClick={() => setShowDeleteModal(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-800 rounded-2xl p-6 max-w-md w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="text-center">
                <span className="text-5xl mb-4 block"></span>
                <h2 className="text-xl font-bold text-white mb-2">Tenant Verwijderen?</h2>
                <p className="text-slate-400 mb-2">
                  Weet je zeker dat je <span className="text-white font-semibold">{showDeleteModal.business_name}</span> wilt verwijderen?
                </p>
                <p className="text-red-400 text-sm mb-6">
                  Dit verwijdert ALLE data: orders, producten, klanten, reviews, etc. Dit kan niet ongedaan worden!
                </p>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setShowDeleteModal(null)}
                  className="flex-1 px-4 py-3 bg-slate-700 hover:bg-slate-600 text-white rounded-xl transition-colors"
                >
                  Annuleren
                </button>
                <button
                  onClick={() => handleDeleteTenant(showDeleteModal)}
                  disabled={saving}
                  className="flex-1 px-4 py-3 bg-red-500 hover:bg-red-600 text-white rounded-xl font-medium transition-colors disabled:opacity-50"
                >
                  {saving ? 'Verwijderen...': 'Definitief Verwijderen'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <footer className="max-w-7xl mx-auto px-4 py-8 mt-4 border-t border-slate-800 text-center text-slate-500 text-xs space-y-3">
        <p>
          <span className="text-slate-400">Deploy-build:</span>{' '}
          <code className="text-orange-400 bg-slate-800 px-2 py-0.5 rounded">
            {(process.env.NEXT_PUBLIC_BUILD_SHA || 'local').slice(0, 7)}
          </code>
          <span className="text-slate-600 ml-2">
            (als dit niet overeenkomt met Vercel → verkeerde site of oude cache)
          </span>
        </p>
        <p className="text-slate-400 max-w-xl mx-auto">
          Zie je <strong className="text-orange-300">geen oranje  Modules</strong> bij Acties? Klik hieronder —
          daarna opnieuw laden.
        </p>
        <button
          type="button"
          onClick={async () => {
            try {
              if ('serviceWorker'in navigator) {
                const regs = await navigator.serviceWorker.getRegistrations()
                await Promise.all(regs.map((r) => r.unregister()))
              }
              if ('caches'in window) {
                const keys = await caches.keys()
                await Promise.all(keys.map((k) => caches.delete(k)))
              }
            } catch {
              /* ignore */
            }
            window.location.reload()
          }}
          className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm font-medium"
        >
          Service worker + offline-cache legen en herladen
        </button>
      </footer>
    </div>
  )
}
