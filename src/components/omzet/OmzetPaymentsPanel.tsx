'use client'

import { useEffect, useMemo, useState } from 'react'
import { fetchTenantOrdersForOmzetOverview } from '@/lib/admin-api'
import type { Order } from '@/lib/admin-api-order-helpers'
import { getOpeningHoursForFiscalReports } from '@/lib/lagoon-fiscal-day'
import {
  buildOmzetPaymentsMonthRows,
  buildOmzetPaymentsYearRows,
  getOmzetPaymentsFetchUtcRange,
  NL_MONTHS,
  sumOmzetPaymentRows,
} from '@/lib/omzet-payments-table'
import type { TenantHourRow } from '@/lib/tenant-business-day'

function fmt(n: number) {
  return `€${n.toFixed(2)}`
}

function addMonths(d: Date, n: number) {
  return new Date(d.getFullYear(), d.getMonth() + n, 1)
}

type PaymentPeriod = 'month' | 'year'

export function OmzetPaymentsPanel({ tenantSlug }: { tenantSlug: string }) {
  const [paymentPeriod, setPaymentPeriod] = useState<PaymentPeriod>('month')
  const [selectedMonth, setSelectedMonth] = useState(() => new Date())
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear())
  const [orders, setOrders] = useState<Order[]>([])
  const [openingHours, setOpeningHours] = useState<TenantHourRow[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    void getOpeningHoursForFiscalReports(tenantSlug).then((hours) => {
      if (!cancelled) setOpeningHours(hours)
    })
    return () => {
      cancelled = true
    }
  }, [tenantSlug])

  useEffect(() => {
    let cancelled = false
    const periodYear = paymentPeriod === 'month' ? selectedMonth.getFullYear() : selectedYear
    const periodMonth = paymentPeriod === 'month' ? selectedMonth.getMonth() : 0
    const { startUTC, endUTC } = getOmzetPaymentsFetchUtcRange(
      paymentPeriod,
      periodYear,
      periodMonth,
      openingHours,
    )

    async function load() {
      setLoading(true)
      try {
        const rows = (await fetchTenantOrdersForOmzetOverview(
          tenantSlug,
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
  }, [tenantSlug, paymentPeriod, selectedMonth, selectedYear, openingHours])

  const paymentsData = useMemo(() => {
    if (paymentPeriod === 'month') {
      return buildOmzetPaymentsMonthRows(
        orders,
        selectedMonth.getFullYear(),
        selectedMonth.getMonth(),
        tenantSlug,
        openingHours,
      )
    }
    return buildOmzetPaymentsYearRows(orders, selectedYear, tenantSlug, openingHours)
  }, [orders, paymentPeriod, selectedMonth, selectedYear, tenantSlug, openingHours])

  const periodTotals = useMemo(() => sumOmzetPaymentRows(paymentsData), [paymentsData])

  return (
    <div className="mt-8 bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
      <div className="p-5 border-b border-gray-100">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-gray-800">Betalingen per dag</h2>
            <span className="text-sm text-gray-400">
              {loading ? 'Laden…' : `${periodTotals.receipts} bonnen`}
            </span>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex bg-gray-100 rounded-xl p-1">
              {(['month', 'year'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPaymentPeriod(p)}
                  className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                    paymentPeriod === p ? 'bg-[#1e293b] text-white' : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {p === 'month' ? 'Maand' : 'Jaar'}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  paymentPeriod === 'month'
                    ? setSelectedMonth(addMonths(selectedMonth, -1))
                    : setSelectedYear((y) => y - 1)
                }
                className="p-2 rounded-lg bg-gray-100 hover:bg-gray-200 transition-colors text-gray-600"
              >
                ‹
              </button>
              <span className="min-w-[130px] text-center text-sm font-medium text-gray-700">
                {paymentPeriod === 'month'
                  ? `${NL_MONTHS[selectedMonth.getMonth()]} ${selectedMonth.getFullYear()}`
                  : selectedYear}
              </span>
              <button
                type="button"
                onClick={() =>
                  paymentPeriod === 'month'
                    ? setSelectedMonth(addMonths(selectedMonth, 1))
                    : setSelectedYear((y) => y + 1)
                }
                className="p-2 rounded-lg bg-gray-100 hover:bg-gray-200 transition-colors text-gray-600"
              >
                ›
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="overflow-x-auto">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-slate-600" />
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-100 text-left">
                <th className="px-6 py-3 text-xs font-medium text-gray-400 uppercase">Datum</th>
                <th className="px-6 py-3 text-xs font-medium text-gray-400 uppercase text-center">Bonnen</th>
                <th className="px-6 py-3 text-xs font-medium text-gray-400 uppercase text-right">Contant</th>
                <th className="px-6 py-3 text-xs font-medium text-gray-400 uppercase text-right">PIN/Kaart</th>
                <th className="px-6 py-3 text-xs font-medium text-gray-400 uppercase text-right">Totaal</th>
              </tr>
            </thead>
            <tbody>
              {paymentsData.map((row) => (
                <tr key={row.label} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4 text-sm font-medium text-gray-700 capitalize">{row.label}</td>
                  <td className="px-6 py-4 text-sm text-gray-600 text-center">{row.receipts}</td>
                  <td className="px-6 py-4 text-sm text-right">
                    {row.cash > 0 ? (
                      <span className="text-gray-800">{fmt(row.cash)}</span>
                    ) : (
                      <span className="text-gray-300">{fmt(0)}</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-sm text-right">
                    {row.card > 0 ? (
                      <span className="text-gray-800">{fmt(row.card)}</span>
                    ) : (
                      <span className="text-gray-300">{fmt(0)}</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-sm text-right font-medium text-gray-900">{fmt(row.total)}</td>
                </tr>
              ))}
              <tr className="bg-gray-50 font-semibold">
                <td className="px-6 py-4 text-sm text-gray-800">Totaal</td>
                <td className="px-6 py-4 text-sm text-gray-800 text-center">{periodTotals.receipts}</td>
                <td className="px-6 py-4 text-sm text-right text-gray-800">{fmt(periodTotals.cash)}</td>
                <td className="px-6 py-4 text-sm text-right text-gray-800">{fmt(periodTotals.card)}</td>
                <td className="px-6 py-4 text-sm text-right text-gray-900">{fmt(periodTotals.total)}</td>
              </tr>
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}