'use client'

import { useEffect, useState } from 'react'
import { fetchTenantOrdersForOmzetOverview } from '@/lib/admin-api'
import type { Order } from '@/lib/admin-api-order-helpers'
import { getOpeningHoursForFiscalReports } from '@/lib/lagoon-fiscal-day'
import { getOmzetPaymentsFetchUtcRange } from '@/lib/omzet-payments-table'
import {
  fetchRangeUtcForFiscalDays,
  listFiscalDaysEndingAt,
  OMZET_DASHBOARD_QUICK_FISCAL_DAYS,
  OMZET_DASHBOARD_STATS_FISCAL_DAYS,
} from '@/lib/revenue-fiscal-stats'
import { getCurrentFiscalReportDate } from '@/lib/omzet-dashboard-stats'
import type { TenantHourRow } from '@/lib/tenant-business-day'

export type SalesReportMonthPaymentPeriod = 'month' | 'year'

/** Snelle fetch (kaarten) + aparte fetch (betalingentabel / maandtotaal). */
export function useSalesReportMonthOrders(tenant: string, enabled: boolean) {
  const [paymentPeriod, setPaymentPeriod] = useState<SalesReportMonthPaymentPeriod>('month')
  const [selectedMonth, setSelectedMonth] = useState(() => new Date())
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear())
  const [quickOrders, setQuickOrders] = useState<Order[]>([])
  const [quickReady, setQuickReady] = useState(false)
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

    const fiscalToday = getCurrentFiscalReportDate(new Date(), openingHours)
    const quickDays = listFiscalDaysEndingAt(fiscalToday, OMZET_DASHBOARD_QUICK_FISCAL_DAYS)
    const { startUTC, endUTC } = fetchRangeUtcForFiscalDays(quickDays, openingHours)

    void (async () => {
      try {
        const rows = (await fetchTenantOrdersForOmzetOverview(
          tenant,
          startUTC,
          endUTC,
        )) as unknown as Order[]
        if (!cancelled) {
          setQuickOrders(rows)
          setQuickReady(true)
        }
      } catch {
        if (!cancelled) {
          setQuickOrders([])
          setQuickReady(true)
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [tenant, enabled, hoursReady, openingHours])

  useEffect(() => {
    if (!enabled || !hoursReady) return
    let cancelled = false

    const fiscalToday = getCurrentFiscalReportDate(new Date(), openingHours)
    const fullDays = listFiscalDaysEndingAt(fiscalToday, OMZET_DASHBOARD_STATS_FISCAL_DAYS)
    const dashboardRange = fetchRangeUtcForFiscalDays(fullDays, openingHours)
    const periodYear = paymentPeriod === 'month' ? selectedMonth.getFullYear() : selectedYear
    const periodMonth = paymentPeriod === 'month' ? selectedMonth.getMonth() : 0
    const panelRange = getOmzetPaymentsFetchUtcRange(
      paymentPeriod,
      periodYear,
      periodMonth,
      openingHours,
    )
    const startUTC =
      dashboardRange.startUTC < panelRange.startUTC
        ? dashboardRange.startUTC
        : panelRange.startUTC
    const endUTC =
      dashboardRange.endUTC > panelRange.endUTC ? dashboardRange.endUTC : panelRange.endUTC

    setPanelLoading(true)

    void (async () => {
      try {
        const rows = (await fetchTenantOrdersForOmzetOverview(
          tenant,
          startUTC,
          endUTC,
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
    openingHours,
    paymentPeriod,
    selectedMonth,
    selectedYear,
  ])

  const monthStatsOrders =
    panelOrders.length > 0
      ? panelOrders
      : quickOrders.length > 0
        ? quickOrders
        : panelOrders

  return {
    quickOrders,
    quickReady,
    panelOrders,
    panelLoading,
    monthStatsOrders,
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