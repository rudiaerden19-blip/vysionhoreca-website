'use client'

import type { ReactNode } from 'react'
import { formatSalesReportEuro } from '@/lib/sales-report/format'
import { useLanguage } from '@/i18n'
import {
  useOmzetDashboardSummary,
  type OmzetDashboardSharedOrders,
} from '@/components/sales-report/use-omzet-dashboard-summary'
import { useTenantModuleFlagsContext } from '@/lib/tenant-module-flags-context'

function pctChange(current: number, previous: number): { value: string; positive: boolean } {
  if (previous === 0) {
    return current > 0 ? { value: '+100%', positive: true } : { value: '0%', positive: true }
  }
  const change = ((current - previous) / previous) * 100
  return {
    value: `${change >= 0 ? '+' : ''}${change.toFixed(0)}%`,
    positive: change >= 0,
  }
}

function StatCard({
  label,
  children,
  footer,
}: {
  label: string
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <div className="rounded-sm border border-[#e5e7eb] bg-white p-4 shadow-sm">
      <p className="text-sm text-[#6b7280]">{label}</p>
      <div className="mt-2 text-2xl font-semibold tracking-tight text-[#111827]">{children}</div>
      {footer ? <div className="mt-1 text-sm">{footer}</div> : null}
    </div>
  )
}

function StatSkeleton() {
  return <div className="mt-2 h-8 w-24 animate-pulse rounded bg-[#e5e7eb]" aria-hidden />
}

export function SalesReportMonthSummary({
  tenant,
  sharedOrders = null,
}: {
  tenant: string
  sharedOrders?: OmzetDashboardSharedOrders | null
}) {
  const { t } = useLanguage()
  const { moduleAccess, loading: modulesLoading } = useTenantModuleFlagsContext()
  const { stats, loading, monthReady } = useOmzetDashboardSummary(
    tenant,
    moduleAccess,
    modulesLoading,
    sharedOrders,
  )

  const ready = stats != null
  const showSkeleton = !ready && loading
  const ordersChange =
    stats != null ? pctChange(stats.todayOrders, stats.yesterdayOrders) : null
  const revenueChange =
    stats != null ? pctChange(stats.todayRevenue, stats.yesterdayRevenue) : null

  return (
    <div className="mt-5 space-y-4 print:hidden">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t('adminDashboard.stats.ordersToday')}
          footer={
            ordersChange ? (
              <span className={ordersChange.positive ? 'text-[#059669]' : 'text-[#dc2626]'}>
                {ordersChange.value} {t('adminDashboard.stats.vsYesterday')}
              </span>
            ) : null
          }
        >
          {showSkeleton ? <StatSkeleton /> : stats?.todayOrders ?? 0}
        </StatCard>
        <StatCard
          label={t('adminDashboard.stats.revenueToday')}
          footer={
            revenueChange ? (
              <span className={revenueChange.positive ? 'text-[#059669]' : 'text-[#dc2626]'}>
                {revenueChange.value} {t('adminDashboard.stats.vsYesterday')}
              </span>
            ) : null
          }
        >
          {showSkeleton ? <StatSkeleton /> : formatSalesReportEuro(stats?.todayRevenue ?? 0)}
        </StatCard>
        <StatCard
          label={t('adminDashboard.stats.pendingOrders')}
          footer={
            stats && !showSkeleton ? (
              <span className="text-[#6b7280]">
                {stats.pendingOrders > 0
                  ? t('adminDashboard.stats.actionRequired')
                  : t('adminDashboard.stats.allProcessed')}
              </span>
            ) : null
          }
        >
          {showSkeleton ? <StatSkeleton /> : stats?.pendingOrders ?? 0}
        </StatCard>
        <StatCard
          label={t('adminDashboard.stats.rating')}
          footer={
            stats && !showSkeleton ? (
              <span className="text-[#6b7280]">
                {stats.totalReviews} {t('adminDashboard.stats.reviews')}
              </span>
            ) : null
          }
        >
          {showSkeleton ? <StatSkeleton /> : stats?.averageRating || '—'}
        </StatCard>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-sm border border-[#e5e7eb] bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-[#111827]">{t('adminDashboard.thisWeek.title')}</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <p className="text-sm text-[#6b7280]">{t('adminDashboard.thisWeek.totalOrders')}</p>
              {showSkeleton ? (
                <StatSkeleton />
              ) : (
                <p className="mt-1 text-2xl font-semibold text-[#111827]">{stats?.weekOrders ?? 0}</p>
              )}
            </div>
            <div>
              <p className="text-sm text-[#6b7280]">{t('adminDashboard.thisWeek.totalRevenue')}</p>
              {showSkeleton ? (
                <StatSkeleton />
              ) : (
                <p className="mt-1 text-2xl font-semibold text-[#111827]">
                  {formatSalesReportEuro(stats?.weekRevenue ?? 0)}
                </p>
              )}
            </div>
            <div>
              <p className="text-sm text-[#6b7280]">{t('adminDashboard.thisWeek.avgOrder')}</p>
              {showSkeleton ? (
                <StatSkeleton />
              ) : (
                <p className="mt-1 text-2xl font-semibold text-[#111827]">
                  {formatSalesReportEuro(
                    (stats?.weekOrders ?? 0) > 0
                      ? (stats?.weekRevenue ?? 0) / (stats?.weekOrders ?? 1)
                      : 0,
                  )}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-sm border border-[#e5e7eb] bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-[#111827]">{t('adminDashboard.thisMonth.title')}</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-sm text-[#6b7280]">{t('adminDashboard.thisMonth.orders')}</p>
              {showSkeleton || !monthReady ? (
                <StatSkeleton />
              ) : (
                <p className="mt-1 text-2xl font-semibold text-[#111827]">{stats?.monthOrders ?? 0}</p>
              )}
            </div>
            <div>
              <p className="text-sm text-[#6b7280]">{t('adminDashboard.thisMonth.revenue')}</p>
              {showSkeleton || !monthReady ? (
                <StatSkeleton />
              ) : (
                <p className="mt-1 text-2xl font-semibold text-[#111827]">
                  {formatSalesReportEuro(stats?.monthRevenue ?? 0)}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}