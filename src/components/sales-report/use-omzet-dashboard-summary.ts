'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { fetchTenantOrdersForOmzetOverview, type Order } from '@/lib/admin-api'
import { getOpeningHoursForFiscalReports, resolveTenantFiscalDay } from '@/lib/lagoon-fiscal-day'
import { readOmzetDashboardCache, writeOmzetDashboardCache } from '@/lib/omzet-dashboard-cache'
import { buildOmzetDashboardFromOrders, getCurrentFiscalReportDate } from '@/lib/omzet-dashboard-stats'
import type { DashboardStats } from '@/lib/omzet-dashboard-types'
import {
  fetchRangeUtcForFiscalDays,
  listFiscalDaysEndingAt,
  OMZET_DASHBOARD_QUICK_FISCAL_DAYS,
  OMZET_DASHBOARD_STATS_FISCAL_DAYS,
} from '@/lib/revenue-fiscal-stats'
import {
  tenantShouldLoadOrderDashboardData,
  tenantShouldLoadWebsiteReviews,
} from '@/lib/tenant-module-runtime'
import type { TenantModuleFlagsResult } from '@/lib/use-tenant-modules'
import type { TenantHourRow } from '@/lib/tenant-business-day'

export type OmzetDashboardSharedOrders = {
  orders: Order[]
  hours: TenantHourRow[]
  hoursReady: boolean
  quickReady: boolean
  monthStatsReady: boolean
}

export type OmzetPaymentsPanelSharedOrders = {
  orders: Order[]
  hours: TenantHourRow[]
  ordersLoading: boolean
  hoursReady: boolean
}

export function useOmzetDashboardSummary(
  tenant: string,
  moduleAccess: TenantModuleFlagsResult['moduleAccess'],
  modulesLoading: boolean,
  sharedOrders?: OmzetDashboardSharedOrders | null,
) {
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [monthReady, setMonthReady] = useState(false)

  useEffect(() => {
    if (modulesLoading) return
    let cancelled = false

    async function load() {
      const cached = readOmzetDashboardCache(tenant)
      if (cached) {
        setStats(cached.stats)
        setLoading(false)
        setMonthReady(true)
      } else if (!sharedOrders) {
        setLoading(true)
        setMonthReady(false)
      }

      if (!supabase) {
        setLoading(false)
        return
      }

      const today = new Date()
      const loadOrders = tenantShouldLoadOrderDashboardData(moduleAccess)
      const loadReviews = tenantShouldLoadWebsiteReviews(moduleAccess)

      const reviewsPromise = (async (): Promise<{ rating: number }[] | null> => {
        if (!loadReviews) return null
        const { data } = await supabase
          .from('reviews')
          .select('rating')
          .eq('tenant_slug', tenant)
        return data ?? null
      })()

      const useShared = sharedOrders != null && loadOrders

      if (!loadOrders) {
        const reviews = await reviewsPromise
        if (cancelled) return
        setStats({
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
        })
        setMonthReady(true)
        setLoading(false)
        return
      }

      const hours = useShared
        ? sharedOrders.hours
        : await getOpeningHoursForFiscalReports(tenant)
      const resolveFiscalDay = (createdAt: string, h: typeof hours) =>
        resolveTenantFiscalDay(tenant, createdAt, h)
      const fiscalToday = getCurrentFiscalReportDate(today, hours)

      const reviews = await reviewsPromise
      if (cancelled) return

      if (useShared) {
        if (!sharedOrders.hoursReady) return
        const includeMonth = sharedOrders.monthStatsReady
        const built = buildOmzetDashboardFromOrders(
          sharedOrders.orders,
          hours,
          today,
          fiscalToday,
          reviews,
          includeMonth,
          resolveFiscalDay,
        )
        setStats((prev) => {
          const monthFromCache = cached?.stats
          const next = {
            ...built.stats,
            monthOrders: includeMonth
              ? built.stats.monthOrders
              : (prev?.monthOrders ?? monthFromCache?.monthOrders ?? 0),
            monthRevenue: includeMonth
              ? built.stats.monthRevenue
              : (prev?.monthRevenue ?? monthFromCache?.monthRevenue ?? 0),
          }
          if (includeMonth) {
            writeOmzetDashboardCache(tenant, {
              fiscalDay: fiscalToday,
              stats: next,
              recentOrders: built.recentOrders,
            })
          }
          return next
        })
        setLoading(!sharedOrders.quickReady)
        setMonthReady(includeMonth)
        return
      }

      const quickDays = listFiscalDaysEndingAt(fiscalToday, OMZET_DASHBOARD_QUICK_FISCAL_DAYS)
      const fullDays = listFiscalDaysEndingAt(fiscalToday, OMZET_DASHBOARD_STATS_FISCAL_DAYS)
      const quickRange = fetchRangeUtcForFiscalDays(quickDays, hours)
      const fullRange = fetchRangeUtcForFiscalDays(fullDays, hours)
      const needsExtendedMonthFetch =
        quickRange.startUTC !== fullRange.startUTC || quickRange.endUTC !== fullRange.endUTC

      const quickOrdersList = await fetchTenantOrdersForOmzetOverview(
        tenant,
        quickRange.startUTC,
        quickRange.endUTC,
      )

      if (cancelled) return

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
        monthOrders: needsExtendedMonthFetch
          ? (prev?.monthOrders ?? quickBuilt.stats.monthOrders)
          : quickBuilt.stats.monthOrders,
        monthRevenue: needsExtendedMonthFetch
          ? (prev?.monthRevenue ?? quickBuilt.stats.monthRevenue)
          : quickBuilt.stats.monthRevenue,
      }))
      setLoading(false)
      setMonthReady(!needsExtendedMonthFetch)

      if (needsExtendedMonthFetch) {
        const fullOrdersList = await fetchTenantOrdersForOmzetOverview(
          tenant,
          fullRange.startUTC,
          fullRange.endUTC,
        )
        if (cancelled) return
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
        setMonthReady(true)
        writeOmzetDashboardCache(tenant, {
          fiscalDay: fiscalToday,
          stats: fullBuilt.stats,
          recentOrders: fullBuilt.recentOrders,
        })
      } else {
        writeOmzetDashboardCache(tenant, {
          fiscalDay: fiscalToday,
          stats: quickBuilt.stats,
          recentOrders: quickBuilt.recentOrders,
        })
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [tenant, modulesLoading, moduleAccess, sharedOrders])

  return { stats, loading, monthReady }
}