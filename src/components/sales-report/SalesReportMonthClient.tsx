'use client'

import { useMemo } from 'react'
import { OmzetPaymentsPanel } from '@/components/omzet/OmzetPaymentsPanel'
import { SalesReportMonthSummary } from '@/components/sales-report/SalesReportMonthSummary'
import { useSalesReportMonthOrders } from '@/components/sales-report/use-sales-report-month-orders'
import { useLanguage } from '@/i18n'
import { useTenantModuleFlagsContext } from '@/lib/tenant-module-flags-context'
import { tenantShouldLoadOrderDashboardData } from '@/lib/tenant-module-runtime'

export function SalesReportMonthClient({ tenant }: { tenant: string }) {
  const { t } = useLanguage()
  const { moduleAccess } = useTenantModuleFlagsContext()
  const loadOrders = tenantShouldLoadOrderDashboardData(moduleAccess)
  const monthOrders = useSalesReportMonthOrders(tenant, loadOrders)

  const summaryShared = useMemo(
    () =>
      loadOrders
        ? {
            orders: monthOrders.monthStatsOrders,
            hours: monthOrders.openingHours,
            hoursReady: monthOrders.hoursReady,
            quickReady: monthOrders.quickReady,
            monthStatsReady: !monthOrders.panelLoading,
          }
        : null,
    [
      loadOrders,
      monthOrders.monthStatsOrders,
      monthOrders.openingHours,
      monthOrders.hoursReady,
      monthOrders.quickReady,
      monthOrders.panelLoading,
      monthOrders.panelOrders.length,
    ],
  )

  const panelShared = useMemo(
    () =>
      loadOrders
        ? {
            orders: monthOrders.panelOrders,
            hours: monthOrders.openingHours,
            ordersLoading: monthOrders.panelLoading && monthOrders.panelOrders.length === 0,
            hoursReady: monthOrders.hoursReady,
          }
        : null,
    [
      loadOrders,
      monthOrders.panelOrders,
      monthOrders.openingHours,
      monthOrders.panelLoading,
      monthOrders.panelOrders.length,
      monthOrders.hoursReady,
    ],
  )

  return (
    <div className="sales-report-page min-h-full bg-[#f3f4f6] px-2 py-5 sm:px-4 sm:py-7 print:bg-white print:px-2 md:-mx-2 md:px-4">
      <div className="mx-auto w-full max-w-[min(100%,1760px)]">
        <div className="flex flex-wrap items-start justify-between gap-4 print:hidden">
          <h1 className="text-2xl font-semibold tracking-tight text-[#111827]">
            {t('salesReportMonth.title')}
          </h1>
        </div>

        <SalesReportMonthSummary tenant={tenant} sharedOrders={summaryShared} />

        {loadOrders ? (
          <div className="mt-4 rounded-sm border border-[#e5e7eb] bg-white shadow-sm print:border-0 print:shadow-none">
            <OmzetPaymentsPanel
              tenantSlug={tenant}
              appearance="salesReport"
              sharedOrders={panelShared}
              paymentPeriod={monthOrders.paymentPeriod}
              onPaymentPeriodChange={monthOrders.setPaymentPeriod}
              selectedMonth={monthOrders.selectedMonth}
              onSelectedMonthChange={monthOrders.setSelectedMonth}
              selectedYear={monthOrders.selectedYear}
              onSelectedYearChange={monthOrders.setSelectedYear}
            />
          </div>
        ) : null}
      </div>
    </div>
  )
}