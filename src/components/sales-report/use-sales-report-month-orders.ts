'use client'

import { useEffect, useState } from 'react'
import { fetchTenantOrdersForOmzetOverview } from '@/lib/admin-api'
import type { Order } from '@/lib/admin-api-order-helpers'
import { getOpeningHoursForFiscalReports } from '@/lib/lagoon-fiscal-day'
import { getOmzetPaymentsFetchUtcRange } from '@/lib/omzet-payments-table'
import {
  fetchRangeUtcForFiscalDays,
  listFiscalDaysEndingAt,
  OMZET_DASHBOARD_STATS_FISCAL_DAYS,
} from '@/lib/revenue-fiscal-stats'
import { getCurrentFiscalReportDate } from '@/lib/omzet-dashboard-stats'
import type { TenantHourRow } from '@/lib/tenant-business-day'

export type SalesReportMonthPaymentPeriod = 'month' | 'year'

/** Eén Supabase-venster voor kaarten én betalingentabel (geen dubbele fetch). */
export function useSalesReportMonthOrders(tenant: string, enabled: boolean) {
  const [paymentPeriod, setPaymentPeriod] = useState<SalesReportMonthPaymentPeriod>('month')
  const [selectedMonth, setSelectedMonth] = useState(() => new Date())
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear())
  const [orders, setOrders] = useState<Order[]>([])
  const [openingHours, setOpeningHours] = useState<TenantHourRow[]>([])
  const [hoursReady, setHoursReady] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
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

    async function load() {
      setLoading(true)
      try {
        const rows = (await fetchTenantOrdersForOmzetOverview(
          tenant,
          startUTC,
          endUTC,
        )) as unknown as Order[]
        if (!cancelled) setOrders(rows)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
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

  return {
    orders,
    openingHours,
    hoursReady,
    loading,
    paymentPeriod,
    setPaymentPeriod,
    selectedMonth,
    setSelectedMonth,
    selectedYear,
    setSelectedYear,
  }
}