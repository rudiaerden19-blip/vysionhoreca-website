'use client'

import { useState, useEffect, useLayoutEffect } from 'react'
import { motion } from 'framer-motion'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { useLanguage } from '@/i18n'
import {
  fetchTenantOrdersForOmzetOverview,
  getTenantSettings,
  type Order,
} from '@/lib/admin-api'
import { getOpeningHoursForFiscalReports, resolveTenantFiscalDay } from '@/lib/lagoon-fiscal-day'
import {
  readOmzetDashboardCache,
  writeOmzetDashboardCache,
  type OmzetDashboardRecentOrder,
} from '@/lib/omzet-dashboard-cache'
import {
  buildOmzetDashboardFromOrders,
  getCurrentFiscalReportDate,
} from '@/lib/omzet-dashboard-stats'
import type { DashboardStats } from '@/lib/omzet-dashboard-types'
import {
  fetchRangeUtcForFiscalDays,
  listFiscalDaysEndingAt,
  OMZET_DASHBOARD_QUICK_FISCAL_DAYS,
  OMZET_DASHBOARD_STATS_FISCAL_DAYS,
} from '@/lib/revenue-fiscal-stats'
import { OmzetPaymentsPanel } from '@/components/omzet/OmzetPaymentsPanel'
import { useTenantModuleFlagsContext } from '@/lib/tenant-module-flags-context'
import {
  tenantShouldLoadOrderDashboardData,
  tenantShouldLoadWebsiteReviews,
} from '@/lib/tenant-module-runtime'
import { isOwnerSessionFreshForTenant, isSuperAdminLoggedIn } from '@/lib/auth-headers'
import {
  adminDashboardBackgroundImageStyle,
  resolveAdminDashboardBackground,
} from '@/lib/tenant-dashboard-background'
import Image from 'next/image'

function StatSkeleton({ onPhoto }: { onPhoto: boolean }) {
  return (
    <div
      className={`h-9 w-28 max-w-full rounded-lg animate-pulse ${
        onPhoto ? 'bg-white/30' : 'bg-gray-200'
      }`}
      aria-hidden
    />
  )
}

export default function AdminDashboard({ params }: { params: { tenant: string } }) {
  const { t } = useLanguage()
  const router = useRouter()
  const { moduleAccess, loading: modulesLoading } = useTenantModuleFlagsContext()
  const [businessName, setBusinessName] = useState<string>('')
  const [dashboardBackground, setDashboardBackground] = useState<
    ReturnType<typeof resolveAdminDashboardBackground>
  >(null)

  // Welkomstpagina: eerste sessiebezoek zonder ENTER op /welkom. Na wachtwoord-login is de eigenaar
  // al geïdentificeerd — niet opnieuw forceren (anders: login wiste vlag + kassa zet ze niet → Overzicht → splash).
  useEffect(() => {
    try {
      if (typeof window === 'undefined') return
      if (isSuperAdminLoggedIn()) return
      if (isOwnerSessionFreshForTenant(params.tenant)) return
      const key = `vysion_welcomed_${params.tenant}`
      const seen = sessionStorage.getItem(key)
      if (!seen) {
        router.replace(`/shop/${params.tenant}/welkom`)
      }
    } catch { /* ignore */ }
  }, [params.tenant, router])
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [recentOrders, setRecentOrders] = useState<OmzetDashboardRecentOrder[]>([])
  const [statsLoading, setStatsLoading] = useState(true)
  const [monthStatsReady, setMonthStatsReady] = useState(false)

  // Haal de business name op
  useEffect(() => {
    async function loadBusinessName() {
      const settings = await getTenantSettings(params.tenant)
      if (settings?.business_name) {
        // Toon de volledige business name (bijv. "Frituur Nolim")
        // Zorg dat elk woord met een hoofdletter begint
        const capitalizedName = settings.business_name.split(' ').map((word: string) => 
          word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
        ).join(' ')
        setBusinessName(capitalizedName)
      }
      setDashboardBackground(
        resolveAdminDashboardBackground(
          (settings as { admin_dashboard_background_image?: string | null } | null)
            ?.admin_dashboard_background_image,
        ),
      )
    }
    loadBusinessName()
  }, [params.tenant])

  useEffect(() => {
    if (modulesLoading) return
    void loadDashboardData(moduleAccess)
  }, [params.tenant, modulesLoading, moduleAccess])

  async function loadDashboardData(access: typeof moduleAccess) {
    const cached = readOmzetDashboardCache(params.tenant)
    if (cached) {
      setStats(cached.stats)
      setRecentOrders(cached.recentOrders)
      setMonthStatsReady(true)
      setStatsLoading(false)
    } else if (!cached) {
      setStatsLoading(true)
      setMonthStatsReady(false)
    }

    if (!supabase) {
      console.warn('Supabase not configured - showing empty dashboard')
      setStatsLoading(false)
      return
    }

    const today = new Date()
    const loadOrders = tenantShouldLoadOrderDashboardData(access)
    const loadReviews = tenantShouldLoadWebsiteReviews(access)

    const reviewsPromise = (async (): Promise<{ rating: number }[] | null> => {
      if (!loadReviews) return null
      const { data } = await supabase
        .from('reviews')
        .select('rating')
        .eq('tenant_slug', params.tenant)
      return data ?? null
    })()

    if (loadOrders) {
      const hours = await getOpeningHoursForFiscalReports(params.tenant)
      const resolveFiscalDay = (createdAt: string, h: typeof hours) =>
        resolveTenantFiscalDay(params.tenant, createdAt, h)
      const fiscalToday = getCurrentFiscalReportDate(today, hours)
      const quickDays = listFiscalDaysEndingAt(fiscalToday, OMZET_DASHBOARD_QUICK_FISCAL_DAYS)
      const fullDays = listFiscalDaysEndingAt(fiscalToday, OMZET_DASHBOARD_STATS_FISCAL_DAYS)
      const quickRange = fetchRangeUtcForFiscalDays(quickDays, hours)
      const fullRange = fetchRangeUtcForFiscalDays(fullDays, hours)
      const needsExtendedMonthFetch =
        quickRange.startUTC !== fullRange.startUTC || quickRange.endUTC !== fullRange.endUTC

      const [quickOrdersList, reviews] = await Promise.all([
        fetchTenantOrdersForOmzetOverview(
          params.tenant,
          quickRange.startUTC,
          quickRange.endUTC,
        ),
        reviewsPromise,
      ])

      const quickOrders = quickOrdersList as unknown as Order[]
      const quickBuilt = buildOmzetDashboardFromOrders(
        quickOrders,
        hours,
        today,
        fiscalToday,
        reviews,
        !needsExtendedMonthFetch,
        resolveFiscalDay,
      )

      setStats((prev) => ({
        ...quickBuilt.stats,
        monthOrders: needsExtendedMonthFetch ? (prev?.monthOrders ?? quickBuilt.stats.monthOrders) : quickBuilt.stats.monthOrders,
        monthRevenue: needsExtendedMonthFetch
          ? (prev?.monthRevenue ?? quickBuilt.stats.monthRevenue)
          : quickBuilt.stats.monthRevenue,
      }))
      setRecentOrders(quickBuilt.recentOrders)
      setStatsLoading(false)
      setMonthStatsReady(!needsExtendedMonthFetch)

      if (needsExtendedMonthFetch) {
        const fullOrdersList = await fetchTenantOrdersForOmzetOverview(
          params.tenant,
          fullRange.startUTC,
          fullRange.endUTC,
        )
        const fullOrders = fullOrdersList as unknown as Order[]
        const fullBuilt = buildOmzetDashboardFromOrders(
          fullOrders,
          hours,
          today,
          fiscalToday,
          reviews,
          true,
          resolveFiscalDay,
        )
        setStats(fullBuilt.stats)
        setRecentOrders(fullBuilt.recentOrders)
        setMonthStatsReady(true)
        writeOmzetDashboardCache(params.tenant, {
          fiscalDay: fiscalToday,
          stats: fullBuilt.stats,
          recentOrders: fullBuilt.recentOrders,
        })
      } else {
        writeOmzetDashboardCache(params.tenant, {
          fiscalDay: fiscalToday,
          stats: quickBuilt.stats,
          recentOrders: quickBuilt.recentOrders,
        })
      }
    } else {
      const reviews = await reviewsPromise
      const emptyStats: DashboardStats = {
        todayOrders: 0,
        todayRevenue: 0,
        yesterdayOrders: 0,
        yesterdayRevenue: 0,
        weekOrders: 0,
        weekRevenue: 0,
        monthOrders: 0,
        monthRevenue: 0,
        pendingOrders: 0,
        averageRating:
          reviews && reviews.length > 0
            ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10
            : 0,
        totalReviews: reviews?.length || 0,
      }
      setStats(emptyStats)
      setRecentOrders([])
      setMonthStatsReady(true)
      setStatsLoading(false)
    }
  }

  const statusColors: Record<string, { bg: string; text: string; labelKey: string }> = {
    pending: { bg: 'bg-gray-100', text: 'text-gray-800', labelKey: 'pending'},
    confirmed: { bg: 'bg-purple-100', text: 'text-purple-700', labelKey: 'confirmed'},
    preparing: { bg: 'bg-yellow-100', text: 'text-yellow-700', labelKey: 'preparing'},
    ready: { bg: 'bg-green-100', text: 'text-green-700', labelKey: 'ready'},
    delivered: { bg: 'bg-emerald-100', text: 'text-emerald-700', labelKey: 'delivered'},
    completed: { bg: 'bg-gray-100', text: 'text-gray-700', labelKey: 'completed'},
    cancelled: { bg: 'bg-red-100', text: 'text-red-700', labelKey: 'cancelled'},
  }


  function getTimeAgo(dateString: string): string {
    const date = new Date(dateString)
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    
    if (diffMins < 1) return t('adminDashboard.time.justNow')
    if (diffMins < 60) return `${diffMins} ${t('adminDashboard.time.minAgo')}`
    const diffHours = Math.floor(diffMins / 60)
    if (diffHours < 24) return `${diffHours} ${t('adminDashboard.time.hoursAgo')}`
    const diffDays = Math.floor(diffHours / 24)
    return `${diffDays} ${diffDays > 1 ? t('adminDashboard.time.daysAgo') : t('adminDashboard.time.dayAgo')}`
  }

  function getPercentageChange(current: number, previous: number): { value: string; positive: boolean } {
    if (previous === 0) {
      return current > 0 ? { value: '+100%', positive: true } : { value: '0%', positive: true }
    }
    const change = ((current - previous) / previous) * 100
    return {
      value: `${change >= 0 ? '+': ''}${change.toFixed(0)}%`,
      positive: change >= 0
    }
  }

  const statsReady = stats !== null
  const showPrimarySkeleton = !statsReady && statsLoading
  const ordersChange = statsReady
    ? getPercentageChange(stats.todayOrders, stats.yesterdayOrders)
    : null
  const revenueChange = statsReady
    ? getPercentageChange(stats.todayRevenue, stats.yesterdayRevenue)
    : null

  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
  }, [])

  if (modulesLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
      </div>
    )
  }

  const hasDashboardBg = Boolean(dashboardBackground?.url)
  const cardSurface = hasDashboardBg
    ? 'rounded-2xl bg-white/18 p-6 ring-1 ring-white/30 backdrop-blur-[6px]'
    : 'bg-white rounded-2xl p-6 shadow-sm'
  const panelSurface = hasDashboardBg
    ? 'rounded-2xl bg-white/18 px-5 py-4 ring-1 ring-white/30 backdrop-blur-[6px]'
    : ''
  const orderRowSurface = hasDashboardBg
    ? 'rounded-xl p-4 ring-1 ring-white/35 bg-white/10 backdrop-blur-[4px]'
    : 'rounded-xl bg-gray-50 p-4'
  const photoTextShadow = hasDashboardBg
    ? '[text-shadow:0_1px_3px_rgba(0,0,0,0.9),0_0_12px_rgba(0,0,0,0.55)]'
    : ''
  const photoFg = hasDashboardBg ? `text-white ${photoTextShadow}`: 'text-gray-900'
  const photoFgMuted = hasDashboardBg
    ? `text-white/90 ${photoTextShadow}`
    : 'text-gray-500'
  const photoLinkClass = hasDashboardBg
    ? 'text-white/95 hover:text-white text-sm font-medium underline-offset-2 hover:underline'
    : 'text-gray-900 hover:text-black text-sm font-medium'
  const mutedOnPhoto = hasDashboardBg ? `text-sm font-medium ${photoFgMuted}`: 'text-sm text-gray-500'
  const statLabelClass = hasDashboardBg
    ? `text-sm font-semibold ${photoFg}`
    : 'text-gray-500 text-sm'
  const statusBadgeOnPhoto = hasDashboardBg
    ? 'text-xs px-2 py-1 rounded-full bg-black/35 text-white ring-1 ring-white/30'
    : ''
  const statNumberClass = `text-3xl font-bold ${photoFg}`

  return (
    <div
      className="relative -mx-4 -mt-4 min-h-[calc(100dvh-3.5rem)] overflow-hidden pb-4 md:-mx-6 md:-mt-6 md:pb-6"
      data-testid="admin-dashboard-shell"
    >
      {dashboardBackground ? (
        <>
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
            <Image
              src={dashboardBackground.url}
              alt=""
              fill
              priority
              sizes="100vw"
              quality={60}
              className="object-cover"
              style={adminDashboardBackgroundImageStyle(dashboardBackground)}
            />
          </div>
        </>
      ) : null}
      <div className="relative z-10 mx-auto max-w-7xl px-4 pb-8 md:px-6">
      {/* Header */}
      <div
        className={
          hasDashboardBg ? `mb-8 ${panelSurface}`: 'mb-8 pt-1'
        }
      >
        <motion.h1
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className={`text-3xl font-bold ${photoFg}`}
        >
          {t('adminDashboard.welcome')} {businessName}
        </motion.h1>
        <p className={`mt-1 font-medium ${photoFgMuted}`}>{t('adminDashboard.subtitle')}</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className={cardSurface}
        >
          <div className="mb-4">
            <span className={statLabelClass}>{t('adminDashboard.stats.ordersToday')}</span>
          </div>
          {showPrimarySkeleton ? (
            <StatSkeleton onPhoto={hasDashboardBg} />
          ) : (
            <p className={statNumberClass}>{stats!.todayOrders}</p>
          )}
          {ordersChange ? (
            <p
              className={`text-sm mt-1 ${
                hasDashboardBg
                  ? ordersChange.positive
                    ? 'text-emerald-200'
                    : 'text-red-200'
                  : ordersChange.positive
                    ? 'text-green-500'
                    : 'text-red-500'
              }`}
            >
              {ordersChange.value} {t('adminDashboard.stats.vsYesterday')}
            </p>
          ) : (
            <p className={`text-sm mt-1 min-h-[1.25rem] ${photoFgMuted}`} />
          )}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className={cardSurface}
        >
          <div className="mb-4">
            <span className={statLabelClass}>{t('adminDashboard.stats.revenueToday')}</span>
          </div>
          {showPrimarySkeleton ? (
            <StatSkeleton onPhoto={hasDashboardBg} />
          ) : (
            <p className={statNumberClass}>€{stats!.todayRevenue.toFixed(2)}</p>
          )}
          {revenueChange ? (
            <p
              className={`text-sm mt-1 ${
                hasDashboardBg
                  ? revenueChange.positive
                    ? 'text-emerald-200'
                    : 'text-red-200'
                  : revenueChange.positive
                    ? 'text-green-500'
                    : 'text-red-500'
              }`}
            >
              {revenueChange.value} {t('adminDashboard.stats.vsYesterday')}
            </p>
          ) : (
            <p className={`text-sm mt-1 min-h-[1.25rem] ${photoFgMuted}`} />
          )}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className={cardSurface}
        >
          <div className="mb-4">
            <span className={statLabelClass}>{t('adminDashboard.stats.pendingOrders')}</span>
          </div>
          {showPrimarySkeleton ? (
            <StatSkeleton onPhoto={hasDashboardBg} />
          ) : (
            <p className={statNumberClass}>{stats!.pendingOrders}</p>
          )}
          {!showPrimarySkeleton && stats ? (
            <p
              className={`text-sm mt-1 ${
                hasDashboardBg
                  ? stats.pendingOrders > 0
                    ? 'text-sky-200'
                    : 'text-emerald-200'
                  : stats.pendingOrders > 0
                    ? 'text-gray-900'
                    : 'text-green-500'
              }`}
            >
              {stats.pendingOrders > 0
                ? t('adminDashboard.stats.actionRequired')
                : t('adminDashboard.stats.allProcessed')}
            </p>
          ) : (
            <p className={`text-sm mt-1 min-h-[1.25rem] ${photoFgMuted}`} />
          )}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className={cardSurface}
        >
          <div className="mb-4">
            <span className={statLabelClass}>{t('adminDashboard.stats.rating')}</span>
          </div>
          {showPrimarySkeleton ? (
            <StatSkeleton onPhoto={hasDashboardBg} />
          ) : (
            <p className={`text-3xl font-bold ${photoFg}`}>{stats!.averageRating || '-'}</p>
          )}
          {!showPrimarySkeleton && stats ? (
            <p className={`${statLabelClass} mt-1`}>
              {stats.totalReviews} {t('adminDashboard.stats.reviews')}
            </p>
          ) : (
            <p className={`${statLabelClass} mt-1 min-h-[1.25rem]`} />
          )}
        </motion.div>
      </div>


      <div className="max-w-3xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
          className={cardSurface}
        >
          <div className="flex items-center justify-between mb-6">
            <h2 className={`text-lg font-semibold ${photoFg}`}>
              {t('adminDashboard.recentOrders.title')}
            </h2>
            {moduleAccess['online-bestellingen'] && (
              <Link href={`/shop/${params.tenant}/admin/bestellingen`} className={photoLinkClass}>
                {t('adminDashboard.viewAll')} →
              </Link>
            )}
          </div>
          {showPrimarySkeleton ? (
            <div className="space-y-4" aria-busy>
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className={`h-16 rounded-xl animate-pulse ${
                    hasDashboardBg ? 'bg-white/20' : 'bg-gray-100'
                  }`}
                />
              ))}
            </div>
          ) : recentOrders.length === 0 ? (
            <div className={`text-center py-8 ${hasDashboardBg ? 'text-white/80': 'text-gray-400'}`}>
              <p className="text-4xl mb-2"></p>
              <p>{t('adminDashboard.recentOrders.noOrders')}</p>
            </div>
          ) : (
            <div className="space-y-4">
              {recentOrders.map((order) => (
                <div
                  key={order.id}
                  className={`flex items-center justify-between ${orderRowSurface}`}
                >
                  <div className="flex items-center gap-4">
                    <div
                      className={
                        hasDashboardBg
                          ? 'flex h-10 w-10 items-center justify-center rounded-full bg-black/35 ring-1 ring-white/35'
                          : 'flex h-10 w-10 items-center justify-center rounded-full bg-gray-100'
                      }
                    >
                      <span
                        className={`text-sm font-bold ${hasDashboardBg ? 'text-white': 'text-gray-900'}`}
                      >
                        {order.customer_name[0]?.toUpperCase()}
                      </span>
                    </div>
                    <div>
                      <p className={`font-medium ${photoFg}`}>
                        {order.order_number} · {order.customer_name}
                      </p>
                      <p className={mutedOnPhoto}>
                        {getTimeAgo(order.created_at)}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className={`font-bold ${photoFg}`}>€{order.total.toFixed(2)}</p>
                    <span
                      className={
                        statusBadgeOnPhoto ||
                        `text-xs px-2 py-1 rounded-full ${statusColors[order.status]?.bg || 'bg-gray-100'} ${statusColors[order.status]?.text || 'text-gray-700'}`
                      }
                    >
                      {t(`adminDashboard.status.${statusColors[order.status]?.labelKey || 'pending'}`)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.div>
      </div>

      {/* Week + maand */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8 }}
          className="rounded-2xl bg-black p-6 text-white"
        >
          <h2 className="text-lg font-semibold mb-4">{t('adminDashboard.thisWeek.title')}</h2>
          <div className="grid md:grid-cols-3 gap-6">
            <div>
              <p className="text-white/70 text-sm">{t('adminDashboard.thisWeek.totalOrders')}</p>
              {showPrimarySkeleton ? (
                <div className="mt-1 h-9 w-24 rounded-lg bg-white/25 animate-pulse" aria-hidden />
              ) : (
                <p className="text-3xl font-bold">{stats!.weekOrders}</p>
              )}
            </div>
            <div>
              <p className="text-white/70 text-sm">{t('adminDashboard.thisWeek.totalRevenue')}</p>
              {showPrimarySkeleton ? (
                <div className="mt-1 h-9 w-28 rounded-lg bg-white/25 animate-pulse" aria-hidden />
              ) : (
                <p className="text-3xl font-bold">€{stats!.weekRevenue.toFixed(2)}</p>
              )}
            </div>
            <div>
              <p className="text-white/70 text-sm">{t('adminDashboard.thisWeek.avgOrder')}</p>
              {showPrimarySkeleton ? (
                <div className="mt-1 h-9 w-24 rounded-lg bg-white/25 animate-pulse" aria-hidden />
              ) : (
                <p className="text-3xl font-bold">
                  €
                  {stats!.weekOrders > 0
                    ? (stats!.weekRevenue / stats!.weekOrders).toFixed(2)
                    : '0.00'}
                </p>
              )}
            </div>
          </div>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.85 }}
          className={`${cardSurface}`}
        >
          <h2 className={`text-lg font-semibold mb-4 ${photoFg}`}>Deze maand</h2>
          <div className="grid grid-cols-2 gap-6">
            <div>
              <p className={statLabelClass}>Bestellingen</p>
              {!monthStatsReady || showPrimarySkeleton ? (
                <StatSkeleton onPhoto={hasDashboardBg} />
              ) : (
                <p className={`text-3xl font-bold ${photoFg}`}>{stats!.monthOrders}</p>
              )}
            </div>
            <div>
              <p className={statLabelClass}>Omzet</p>
              {!monthStatsReady || showPrimarySkeleton ? (
                <StatSkeleton onPhoto={hasDashboardBg} />
              ) : (
                <p className={`text-3xl font-bold ${photoFg}`}>€{stats!.monthRevenue.toFixed(2)}</p>
              )}
            </div>
          </div>
        </motion.div>
      </div>

      {tenantShouldLoadOrderDashboardData(moduleAccess) ? (
        <OmzetPaymentsPanel tenantSlug={params.tenant} />
      ) : null}
      </div>
    </div>
  )
}
