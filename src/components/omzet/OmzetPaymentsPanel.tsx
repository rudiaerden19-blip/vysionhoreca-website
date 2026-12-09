'use client'

import { useMemo, useState } from 'react'
import type { Order } from '@/lib/admin-api-order-helpers'
import {
  buildOmzetPaymentsMonthRows,
  buildOmzetPaymentsYearRows,
  NL_MONTHS,
  sumOmzetPaymentRows,
} from '@/lib/omzet-payments-table'

function fmt(n: number) {
  return `€${n.toFixed(2)}`
}

function addMonths(d: Date, n: number) {
  return new Date(d.getFullYear(), d.getMonth() + n, 1)
}

type PaymentPeriod = 'month' | 'year'

export function OmzetPaymentsPanel({ orders }: { orders: Order[] }) {
  const [paymentPeriod, setPaymentPeriod] = useState<PaymentPeriod>('month')
  const [selectedMonth, setSelectedMonth] = useState(() => new Date())
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear())

  const paymentsData = useMemo(() => {
    if (paymentPeriod === 'month') {
      return buildOmzetPaymentsMonthRows(
        orders,
        selectedMonth.getFullYear(),
        selectedMonth.getMonth(),
      )
    }
    return buildOmzetPaymentsYearRows(orders, selectedYear)
  }, [orders, paymentPeriod, selectedMonth, selectedYear])

  const periodTotals = useMemo(() => sumOmzetPaymentRows(paymentsData), [paymentsData])

  return (
    <div className="mt-8 bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
      <div className="p-5 border-b border-gray-100">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-gray-800">Betalingen per dag</h2>
            <span className="text-sm text-gray-400">{periodTotals.receipts} bonnen</span>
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
                <td className="px-6 py-4 text-sm text-right font-bold text-gray-900">{fmt(row.total)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-gray-50 font-bold border-t border-gray-200">
              <td className="px-6 py-4 text-sm text-gray-700">{periodTotals.label}</td>
              <td className="px-6 py-4 text-sm text-center text-gray-700">{periodTotals.receipts}</td>
              <td className="px-6 py-4 text-sm text-right text-emerald-600">{fmt(periodTotals.cash)}</td>
              <td className="px-6 py-4 text-sm text-right text-blue-600">{fmt(periodTotals.card)}</td>
              <td className="px-6 py-4 text-sm text-right text-[#1e293b]">{fmt(periodTotals.total)}</td>
            </tr>
          </tfoot>
        </table>
        {paymentsData.every((r) => r.receipts === 0) ? (
          <div className="p-8 text-center text-gray-400 text-sm">Geen betalingen in deze periode</div>
        ) : null}
      </div>
    </div>
  )
}