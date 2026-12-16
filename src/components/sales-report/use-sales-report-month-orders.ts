'use client'

import { useEffect, useMemo, useState } from 'react'
import { fetchTenantOrdersForOmzetOverview } from '@/lib/admin-api'
import type { Order } from '@/lib/admin-api-order-helpers'
import { getOpeningHoursForFiscalReports } from '@/lib/lagoon-fiscal-day'
import { getOmzetPaymentsFetchUtcRange } from '@/lib/omzet-payments-table'
import {
  filterOrdersInCreatedAtRange,
  unionUtcRanges,
  utcRangeCovers,
} from '@/lib/omzet-overview-range'
import {
  fetchRangeUtcForFiscalDays,
  listFiscalDaysEndingAt,
  OMZET_DASHBOARD_QUICK_FISCAL_DAYS,
  OMZET_DASHBOARD_STATS_FISCAL_DAYS,
} from '@/lib/revenue-fiscal-stats'
import { getCurrentFiscalReportDate } from '@/lib/omzet-dashboard-stats'
import type { TenantHourRow } from '@/lib/tenant-business-day'

export type SalesReportMonthPaymentPeriod = 'month' | 'year'

/** Dashboard: 9→35 werkdagen. Betalingentabel: alleen geselecteerde maand/jaar (geen union met jaar). */
export function useSalesReportMonthOrders(tenant: string, enabled: boolean) {
  const [paymentPeriod, setPaymentPeriod] = useState<SalesReportMonthPaymentPeriod>('month')
  const [selectedMonth, setSelectedMonth] = useState(() => new Date())
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear())
  const [dashboardOrders, setDashboardOrders] = useState<Order[]>([])
  const [dashboardRange, setDashboardRange] = useState<{
    startUTC: string
    endUTC: string
  } | null>(null)
  const [quickReady, setQuickReady] = useState(false)
  const [statsReady, setStatsReady] = useState(false)
  const [panelOrders, setPanelOrders] = useState<Order[]>([])
  const [panelLoading, setPanelLoading] = useState(true)
  const [openingHours, setOpeningHours] = useState<TenantHourRow[]>([])
  const [hoursReady, setHoursReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    setHoursReady(false)
    void getOpeningHoursForFiscalReports(tenant).then((hours) => {
      if (!cancelled) {
        setOpeningHours(hours)
        setHoursReady(true)
      }
    })
    return () => {
      cancelled = true
    }
  }, [tenant])

  useEffect(() => {
    if (!enabled || !hoursReady) return
    let cancelled = false
    setQuickReady(false)
    setStatsReady(false)
    setDashboardOrders([])
    setDashboardRange(null)

    const fiscalToday = getCurrentFiscalReportDate(new Date(), openingHours)
    const quickDays = listFiscalDaysEndingAt(fiscalToday, OMZET_DASHBOARD_QUICK_FISCAL_DAYS)
    const statsDays = listFiscalDaysEndingAt(fiscalToday, OMZET_DASHBOARD_STATS_FISCAL_DAYS)
    const quickRange = fetchRangeUtcForFiscalDays(quickDays, openingHours)
    const statsRange = fetchRangeUtcForFiscalDays(statsDays, openingHours)
    const periodYear = paymentPeriod === 'month' ? selectedMonth.getFullYear() : selectedYear
    const periodMonth = paymentPeriod === 'month' ? selectedMonth.getMonth() : 0
    const panelFetchRange = getOmzetPaymentsFetchUtcRange(
      paymentPeriod,
      periodYear,
      periodMonth,
      openingHours,
    )
    const extendedRange =
      paymentPeriod === 'month'
        ? unionUtcRanges(statsRange, panelFetchRange)
        : statsRange

    void (async () => {
      try {
        const quickRows = (await fetchTenantOrdersForOmzetOverview(
          tenant,
          quickRange.startUTC,
          quickRange.endUTC,
        )) as unknown as Order[]
        if (cancelled) return
        setDashboardOrders(quickRows)
        setDashboardRange(quickRange)
        setQuickReady(true)

        if (
          extendedRange.startUTC !== quickRange.startUTC ||
          extendedRange.endUTC !== quickRange.endUTC
        ) {
          const extendedRows = (await fetchTenantOrdersForOmzetOverview(
            tenant,
            extendedRange.startUTC,
            extendedRange.endUTC,
          )) as unknown as Order[]
          if (!cancelled) {
            setDashboardOrders(extendedRows)
            setDashboardRange(extendedRange)
          }
        } else if (!cancelled) {
          setDashboardRange(extendedRange)
        }
        if (!cancelled) setStatsReady(true)
      } catch {
        if (!cancelled) {
          setDashboardOrders([])
          setQuickReady(true)
          setStatsReady(true)
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [tenant, enabled, hoursReady, openingHours])

  const panelRange = useMemo(() => {
    if (!hoursReady) return null
    const periodYear = paymentPeriod === 'month' ? selectedMonth.getFullYear() : selectedYear
    const periodMonth = paymentPeriod === 'month' ? selectedMonth.getMonth() : 0
    return getOmzetPaymentsFetchUtcRange(
      paymentPeriod,
      periodYear,
      periodMonth,
      openingHours,
    )
  }, [hoursReady, openingHours, paymentPeriod, selectedMonth, selectedYear])

  const statsUtcRange = useMemo(() => {
    if (!hoursReady) return null
    const fiscalToday = getCurrentFiscalReportDate(new Date(), openingHours)
    const statsDays = listFiscalDaysEndingAt(fiscalToday, OMZET_DASHBOARD_STATS_FISCAL_DAYS)
    return fetchRangeUtcForFiscalDays(statsDays, openingHours)
  }, [hoursReady, openingHours])

  useEffect(() => {
    if (!enabled || !hoursReady || !panelRange) return
    let cancelled = false

    if (dashboardRange && utcRangeCovers(panelRange, dashboardRange)) {
      const sliced = filterOrdersInCreatedAtRange(dashboardOrders, panelRange.startUTC, panelRange.endUTC)
      setPanelOrders(sliced as Order[])
      setPanelLoading(false)
      return () => {
        cancelled = true
      }
    }

    if (
      statsUtcRange &&
      utcRangeCovers(panelRange, statsUtcRange) &&
      !quickReady
    ) {
      setPanelLoading(true)
      return () => {
        cancelled = true
      }
    }

    setPanelLoading(true)
    void (async () => {
      try {
        const rows = (await fetchTenantOrdersForOmzetOverview(
          tenant,
          panelRange.startUTC,
          panelRange.endUTC,
        )) as unknown as Order[]
        if (!cancelled) setPanelOrders(rows)
      } finally {
        if (!cancelled) setPanelLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [
    tenant,
    enabled,
    hoursReady,
    panelRange,
    dashboardRange,
    dashboardOrders,
    statsUtcRange,
    quickReady,
  ])

  return {
    quickOrders: dashboardOrders,
    quickReady,
    statsReady,
    panelOrders,
    panelLoading,
    monthStatsOrders: dashboardOrders,
    openingHours,
    hoursReady,
    paymentPeriod,
    setPaymentPeriod,
    selectedMonth,
    setSelectedMonth,
    selectedYear,
    setSelectedYear,
  }
}