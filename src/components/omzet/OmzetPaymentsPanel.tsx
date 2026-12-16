'use client'

import { useEffect, useMemo, useState } from 'react'
import { fetchTenantOrdersForOmzetOverview } from '@/lib/admin-api'
import type { Order } from '@/lib/admin-api-order-helpers'
import type { SalesReportMonthPaymentPeriod } from '@/components/sales-report/use-sales-report-month-orders'
import type { OmzetPaymentsPanelSharedOrders } from '@/components/sales-report/use-omzet-dashboard-summary'
import { getOpeningHoursForFiscalReports } from '@/lib/lagoon-fiscal-day'
import type { TenantHourRow } from '@/lib/tenant-business-day'
import {
  buildOmzetPaymentsMonthRows,
  buildOmzetPaymentsYearRows,
  getOmzetPaymentsFetchUtcRange,
  NL_MONTHS,
  omzetPaymentsTableShowsJetonColumn,
  sumOmzetPaymentRows,
} from '@/lib/omzet-payments-table'
import {
  normalizeKassaJetonDenominations,
  type KassaJetonDenominations,
} from '@/lib/kassa-jeton-math'
import { formatSalesReportEuro } from '@/lib/sales-report/format'
import { supabase } from '@/lib/supabase'
import { useLanguage } from '@/i18n'

function addMonths(d: Date, n: number) {
  return new Date(d.getFullYear(), d.getMonth() + n, 1)
}

type PaymentPeriod = 'month' | 'year'

type Props = {
  tenantSlug: string
  /** Zelfde chrome als verkooprapport producten */
  appearance?: 'salesReport' | 'default'
  /** Verkooprapport maand: geen eigen order-fetch */
  sharedOrders?: OmzetPaymentsPanelSharedOrders | null
  paymentPeriod?: SalesReportMonthPaymentPeriod
  onPaymentPeriodChange?: (p: SalesReportMonthPaymentPeriod) => void
  selectedMonth?: Date
  onSelectedMonthChange?: (d: Date) => void
  selectedYear?: number
  onSelectedYearChange?: (y: number) => void
}

export function OmzetPaymentsPanel({
  tenantSlug,
  appearance = 'default',
  sharedOrders = null,
  paymentPeriod: paymentPeriodProp,
  onPaymentPeriodChange,
  selectedMonth: selectedMonthProp,
  onSelectedMonthChange,
  selectedYear: selectedYearProp,
  onSelectedYearChange,
}: Props) {
  const { t } = useLanguage()
  const salesUi = appearance === 'salesReport'
  const [paymentPeriodLocal, setPaymentPeriodLocal] = useState<PaymentPeriod>('month')
  const [selectedMonthLocal, setSelectedMonthLocal] = useState(() => new Date())
  const [selectedYearLocal, setSelectedYearLocal] = useState(() => new Date().getFullYear())
  const [ordersLocal, setOrdersLocal] = useState<Order[]>([])
  const [openingHoursLocal, setOpeningHoursLocal] = useState<TenantHourRow[]>([])
  const [loadingLocal, setLoadingLocal] = useState(true)
  const [jetonDenoms, setJetonDenoms] = useState<KassaJetonDenominations>(() =>
    normalizeKassaJetonDenominations(null, null),
  )

  const paymentPeriod = paymentPeriodProp ?? paymentPeriodLocal
  const selectedMonth = selectedMonthProp ?? selectedMonthLocal
  const selectedYear = selectedYearProp ?? selectedYearLocal

  const setPaymentPeriod = (p: PaymentPeriod) => {
    if (onPaymentPeriodChange) onPaymentPeriodChange(p)
    else setPaymentPeriodLocal(p)
  }
  const setSelectedMonth = (d: Date) => {
    if (onSelectedMonthChange) onSelectedMonthChange(d)
    else setSelectedMonthLocal(d)
  }
  const setSelectedYear = (y: number) => {
    if (onSelectedYearChange) onSelectedYearChange(y)
    else setSelectedYearLocal(y)
  }

  const usesShared = sharedOrders != null
  const orders = usesShared ? sharedOrders.orders : ordersLocal
  const openingHours = usesShared ? sharedOrders.hours : openingHoursLocal
  const loading = usesShared
    ? (sharedOrders.ordersLoading || !sharedOrders.hoursReady) && orders.length === 0
    : loadingLocal

  useEffect(() => {
    if (usesShared) return
    let cancelled = false
    void getOpeningHoursForFiscalReports(tenantSlug).then((hours) => {
      if (!cancelled) setOpeningHoursLocal(hours)
    })
    return () => {
      cancelled = true
    }
  }, [tenantSlug, usesShared])

  useEffect(() => {
    let cancelled = false
    if (!supabase) return
    void supabase
      .from('tenant_settings')
      .select('kassa_jeton_black_cents,kassa_jeton_white_cents')
      .eq('tenant_slug', tenantSlug)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return
        setJetonDenoms(
          normalizeKassaJetonDenominations(
            data?.kassa_jeton_black_cents,
            data?.kassa_jeton_white_cents,
          ),
        )
      })
    return () => {
      cancelled = true
    }
  }, [tenantSlug])

  useEffect(() => {
    if (usesShared) return
    let cancelled = false
    const periodYear = paymentPeriod === 'month' ? selectedMonth.getFullYear() : selectedYear
    const periodMonth = paymentPeriod === 'month' ? selectedMonth.getMonth() : 0
    const { startUTC, endUTC } = getOmzetPaymentsFetchUtcRange(
      paymentPeriod,
      periodYear,
      periodMonth,
      openingHoursLocal,
    )

    async function load() {
      setLoadingLocal(true)
      try {
        const rows = (await fetchTenantOrdersForOmzetOverview(
          tenantSlug,
          startUTC,
          endUTC,
        )) as unknown as Order[]
        if (!cancelled) setOrdersLocal(rows)
      } finally {
        if (!cancelled) setLoadingLocal(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [
    tenantSlug,
    paymentPeriod,
    selectedMonth,
    selectedYear,
    openingHoursLocal,
    usesShared,
  ])

  const paymentsData = useMemo(() => {
    if (usesShared && !sharedOrders?.hoursReady) return []
    const hours = openingHours ?? []
    if (paymentPeriod === 'month') {
      return buildOmzetPaymentsMonthRows(
        orders,
        selectedMonth.getFullYear(),
        selectedMonth.getMonth(),
        tenantSlug,
        hours,
        jetonDenoms,
      )
    }
    return buildOmzetPaymentsYearRows(
      orders,
      selectedYear,
      tenantSlug,
      hours,
      jetonDenoms,
    )
  }, [
    orders,
    paymentPeriod,
    selectedMonth,
    selectedYear,
    tenantSlug,
    openingHours,
    jetonDenoms,
    usesShared,
    sharedOrders?.hoursReady,
  ])

  const periodTotals = useMemo(() => sumOmzetPaymentRows(paymentsData), [paymentsData])
  const showJetonCol = omzetPaymentsTableShowsJetonColumn(paymentsData)

  const fmt = (n: number) => formatSalesReportEuro(n)

  const moneyCell = (amount: number, strong = false) =>
    amount > 0 ? (
      <span className={strong ? '' : salesUi ? '' : 'text-gray-800'}>{fmt(amount)}</span>
    ) : (
      <span className="text-[#9ca3af]">{fmt(0)}</span>
    )

  const jetonPiecesCell = (pieces: number) =>
    pieces > 0 ? (
      <span className="tabular-nums">{pieces.toLocaleString('nl-BE')}</span>
    ) : (
      <span className="text-[#9ca3af]">0</span>
    )

  const periodLabel =
    paymentPeriod === 'month'
      ? `${NL_MONTHS[selectedMonth.getMonth()]} ${selectedMonth.getFullYear()}`
      : String(selectedYear)

  const periodToggle = (['month', 'year'] as const).map((p) => (
    <button
      key={p}
      type="button"
      onClick={() => setPaymentPeriod(p)}
      className={
        salesUi
          ? `rounded-full border px-3 py-1.5 text-sm ${
              paymentPeriod === p
                ? 'border-[#4f46e5] bg-[#eef2ff] font-medium text-[#3730a3]'
                : 'border-[#d1d5db] bg-white text-[#374151] hover:border-[#9ca3af]'
            }`
          : `px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              paymentPeriod === p ? 'bg-[#1e293b] text-white' : 'text-gray-500 hover:text-gray-700'
            }`
      }
    >
      {p === 'month' ? t('salesReportMonth.periodMonth') : t('salesReportMonth.periodYear')}
    </button>
  ))

  const periodNav = (
    <div
      className={
        salesUi
          ? 'inline-flex items-center rounded-full border border-[#d1d5db] bg-white text-sm text-[#111827]'
          : 'flex items-center gap-1'
      }
    >
      <button
        type="button"
        onClick={() =>
          paymentPeriod === 'month'
            ? setSelectedMonth(addMonths(selectedMonth, -1))
            : setSelectedYear(selectedYear - 1)
        }
        className={
          salesUi
            ? 'px-2 py-1.5 text-[#4f46e5] hover:bg-[#f9fafb]'
            : 'p-2 rounded-lg bg-gray-100 hover:bg-gray-200 transition-colors text-gray-600'
        }
        aria-label={t('salesReportMonth.prevPeriod')}
      >
        ‹
      </button>
      <span
        className={
          salesUi
            ? 'min-w-[8rem] border-x border-[#e5e7eb] px-3 py-1.5 text-center font-medium'
            : 'min-w-[130px] text-center text-sm font-medium text-gray-700'
        }
      >
        {periodLabel}
      </span>
      <button
        type="button"
        onClick={() =>
          paymentPeriod === 'month'
            ? setSelectedMonth(addMonths(selectedMonth, 1))
            : setSelectedYear(selectedYear + 1)
        }
        className={
          salesUi
            ? 'px-2 py-1.5 text-[#4f46e5] hover:bg-[#f9fafb]'
            : 'p-2 rounded-lg bg-gray-100 hover:bg-gray-200 transition-colors text-gray-600'
        }
        aria-label={t('salesReportMonth.nextPeriod')}
      >
        ›
      </button>
    </div>
  )

  const salesToolbar = (
    <div className="flex flex-wrap items-center gap-2">
      {periodToggle}
      {periodNav}
      <div className="rounded-md border border-[#d1d5db] bg-white px-3 py-2 text-sm text-[#111827]">
        <span className="text-[#6b7280]">{t('salesReportMonth.receiptsLabel')}</span>
        <span className="ml-2 font-semibold">{loading ? '…' : periodTotals.receipts}</span>
      </div>
    </div>
  )

  const defaultToolbar = (
    <div className="flex items-center gap-3 flex-wrap">
      <div className="flex rounded-xl bg-gray-100 p-1">{periodToggle}</div>
      {periodNav}
    </div>
  )

  const shellClass = salesUi
    ? 'px-4 py-4 sm:px-5 border-b border-[#e5e7eb]'
    : 'p-5 border-b border-gray-100'

  return (
    <div
      className={
        salesUi ? '' : 'mt-8 bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden'
      }
    >
      <div className={shellClass}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          {!salesUi ? (
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-gray-800">{t('salesReportMonth.tableTitle')}</h2>
              <span className="text-sm text-gray-400">
                {loading ? t('salesReportMonth.loading') : `${periodTotals.receipts} ${t('salesReportMonth.receiptsShort')}`}
              </span>
            </div>
          ) : (
            <p className="text-sm font-medium text-[#374151]">{t('salesReportMonth.tableTitle')}</p>
          )}
          {salesUi ? salesToolbar : defaultToolbar}
        </div>
      </div>
      <div className="overflow-x-auto pb-2">
        {loading ? (
          <p className="px-4 py-12 text-sm text-[#6b7280]">{t('salesReportMonth.loading')}</p>
        ) : (
          <table className={`w-full min-w-[640px] border-collapse text-sm ${salesUi ? '' : ''}`}>
            <thead>
              <tr className={salesUi ? 'bg-[#f9fafb] text-left text-[#374151]' : 'border-b border-gray-100 text-left'}>
                {(
                  [
                    ['date', 'salesReportMonth.cols.date', 'left'],
                    ['receipts', 'salesReportMonth.cols.receipts', 'center'],
                    ['cash', 'salesReportMonth.cols.cash', 'right'],
                    ['card', 'salesReportMonth.cols.card', 'right'],
                    ...(showJetonCol
                      ? ([['jeton', 'salesReportMonth.cols.jeton', 'right']] as const)
                      : []),
                    ['total', 'salesReportMonth.cols.total', 'right'],
                  ] as const
                ).map(([key, labelKey, align]) => (
                  <th
                    key={key}
                    className={
                      salesUi
                        ? `border-b border-[#e5e7eb] px-4 py-3 font-medium ${
                            align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : ''
                          }`
                        : `px-6 py-3 text-xs font-medium text-gray-400 uppercase ${
                            align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : ''
                          }`
                    }
                  >
                    {t(labelKey)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {paymentsData.map((row) => (
                <tr
                  key={row.label}
                  className={
                    salesUi
                      ? 'border-b border-[#f3f4f6] text-[#111827]'
                      : 'border-b border-gray-50 hover:bg-gray-50 transition-colors'
                  }
                >
                  <td className={`px-4 py-3 font-normal capitalize ${salesUi ? '' : 'px-6 py-4 text-sm font-medium text-gray-700'}`}>
                    {row.label}
                  </td>
                  <td className={`px-4 py-3 text-center tabular-nums ${salesUi ? '' : 'px-6 py-4 text-sm text-gray-600'}`}>
                    {row.receipts}
                  </td>
                  <td className={`px-4 py-3 text-right tabular-nums ${salesUi ? '' : 'px-6 py-4 text-sm text-right'}`}>
                    {moneyCell(row.cash)}
                  </td>
                  <td className={`px-4 py-3 text-right tabular-nums ${salesUi ? '' : 'px-6 py-4 text-sm text-right'}`}>
                    {moneyCell(row.card)}
                  </td>
                  {showJetonCol ? (
                    <td className={`px-4 py-3 text-right tabular-nums ${salesUi ? '' : 'px-6 py-4 text-sm text-right'}`}>
                      {jetonPiecesCell(row.jeton)}
                    </td>
                  ) : null}
                  <td
                    className={`px-4 py-3 text-right font-medium tabular-nums ${
                      salesUi ? 'text-[#111827]' : 'px-6 py-4 text-sm text-gray-900'
                    }`}
                  >
                    {fmt(row.total)}
                  </td>
                </tr>
              ))}
              <tr className={salesUi ? 'border-t border-[#e5e7eb] bg-[#fafafa] font-semibold' : 'bg-gray-50 font-semibold'}>
                <td className={`px-4 py-3 ${salesUi ? '' : 'px-6 py-4 text-sm text-gray-800'}`}>
                  {t('salesReportMonth.total')}
                </td>
                <td className={`px-4 py-3 text-center ${salesUi ? '' : 'px-6 py-4 text-sm text-gray-800'}`}>
                  {periodTotals.receipts}
                </td>
                <td className={`px-4 py-3 text-right ${salesUi ? '' : 'px-6 py-4 text-sm text-gray-800'}`}>
                  {fmt(periodTotals.cash)}
                </td>
                <td className={`px-4 py-3 text-right ${salesUi ? '' : 'px-6 py-4 text-sm text-gray-800'}`}>
                  {fmt(periodTotals.card)}
                </td>
                {showJetonCol ? (
                  <td className={`px-4 py-3 text-right ${salesUi ? '' : 'px-6 py-4 text-sm text-gray-800'}`}>
                    {jetonPiecesCell(periodTotals.jeton)}
                  </td>
                ) : null}
                <td className={`px-4 py-3 text-right ${salesUi ? 'text-[#111827]' : 'px-6 py-4 text-sm text-gray-900'}`}>
                  {fmt(periodTotals.total)}
                </td>
              </tr>
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}