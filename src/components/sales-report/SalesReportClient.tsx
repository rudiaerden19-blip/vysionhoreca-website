'use client'

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { authFetch } from '@/lib/auth-headers'
import { getBelgiumDateString } from '@/lib/belgium-date-bounds'
import { getOpeningHoursForFiscalReports } from '@/lib/lagoon-fiscal-day'
import { getCurrentBusinessDay } from '@/lib/tenant-business-day'
import { formatSalesReportEuro } from '@/lib/sales-report/format'
import {
  formatMenuProductCostDraft,
  parseMenuProductCostPrice,
  salesReportMarginLineTotal,
  salesReportMarginPerUnit,
  salesReportProfitForProductRow,
  salesReportPurchaseLineTotal,
  sumSalesReportProfitTotal,
  sumSalesReportPurchaseAndMarginTotals,
} from '@/lib/sales-report/product-cost'
import {
  applyStoredCostsToSalesReportPayload,
  flushPendingSalesReportCostSaves,
  trackSalesReportCostSave,
  readSalesReportStoredProductCost,
  writeSalesReportStoredProductCost,
} from '@/lib/sales-report/product-cost-store'
import {
  formatSalesReportBelgiumDate,
  salesReportPeriodBounds,
  type SalesReportPeriodMode,
} from '@/lib/sales-report/period'
import {
  SALES_REPORT_VAT_STEPS,
  type SalesReportMoneyRow,
  type SalesReportPayload,
  type SalesReportVatFilter,
} from '@/lib/sales-report/types'
import {
  downloadSalesReportPdf,
  salesReportPdfFilename,
} from '@/lib/sales-report/download-pdf'
import { useLanguage } from '@/i18n'

type ColumnId =
  | 'label'
  | 'sales'
  | 'gross'
  | 'net'
  | 'catalogUnit'
  | 'avgUnit'
  | 'purchaseUnit'
  | 'purchaseTotal'
  | 'marginUnit'
  | 'marginTotal'
  | 'quantity'
  | 'profit'

type SortKey = ColumnId
type SortDir = 'asc' | 'desc'

export function SalesReportClient({ tenant }: { tenant: string }) {
  const { t } = useLanguage()
  const calendarToday = getBelgiumDateString()
  const [businessToday, setBusinessToday] = useState(calendarToday)
  const [periodAnchorReady, setPeriodAnchorReady] = useState(false)
  const [periodMode, setPeriodMode] = useState<SalesReportPeriodMode>('today')
  const [pickDate, setPickDate] = useState(calendarToday)

  useEffect(() => {
    let cancelled = false
    setPeriodAnchorReady(false)
    void getOpeningHoursForFiscalReports(tenant).then((hours) => {
      if (cancelled) return
      const fiscal = getCurrentBusinessDay(new Date(), hours)
      setBusinessToday(fiscal)
      setPickDate((prev) => (prev === calendarToday ? fiscal : prev))
      setPeriodAnchorReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [tenant, calendarToday])
  const { from, to } = useMemo(
    () => salesReportPeriodBounds(periodMode, pickDate),
    [periodMode, pickDate],
  )
  const dimension = 'products' as const
  const [vatFilter, setVatFilter] = useState<SalesReportVatFilter>('all')
  const [data, setData] = useState<SalesReportPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pdfExporting, setPdfExporting] = useState(false)
  const [sortKey, setSortKey] = useState<SortKey>('gross')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [showColumnMenu, setShowColumnMenu] = useState(false)
  const loadGenRef = useRef(0)

  const [columns, setColumns] = useState<Record<ColumnId, boolean>>({
    label: true,
    sales: true,
    gross: true,
    net: true,
    catalogUnit: true,
    avgUnit: true,
    purchaseUnit: true,
    purchaseTotal: true,
    marginUnit: true,
    marginTotal: true,
    quantity: true,
    profit: true,
  })

  const selectedPeriodLabel = useMemo(() => {
    if (from === to) return formatSalesReportBelgiumDate(from)
    return `${formatSalesReportBelgiumDate(from)} – ${formatSalesReportBelgiumDate(to)}`
  }, [from, to])

  const selectPeriodMode = (mode: SalesReportPeriodMode) => {
    setPickDate(businessToday)
    setPeriodMode(mode)
  }

  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!periodAnchorReady) return
      const gen = ++loadGenRef.current
      const reqFrom = from
      const reqTo = to
      setLoading(true)
      setError('')
      try {
        const qs = new URLSearchParams({
          tenantSlug: tenant,
          from: reqFrom,
          to: reqTo,
          dimension,
          vat: String(vatFilter),
          timeGrain: 'total',
        })
        const res = await authFetch(`/api/reports/sales?${qs.toString()}`, { signal })
        const json = (await res.json()) as SalesReportPayload & { error?: string; comingSoon?: boolean }
        if (gen !== loadGenRef.current) return
        if (!res.ok) throw new Error(json.error || t('salesReport.errorLoad'))
        if (json.comingSoon) {
          setData({
            rows: [],
            totals: {
              key: 'total',
              productId: null,
              periodKey: null,
              label: 'Totaal',
              pctGrossShare: 0,
              pctOrders: 0,
              pctQuantity: 0,
              salesIncl: 0,
              grossIncl: 0,
              netExcl: 0,
              orderCount: 0,
              quantity: 0,
              catalogUnitPrice: null,
              avgSaleUnitPrice: null,
              purchaseUnitPrice: null,
              marginPerUnit: null,
            },
            vatSubtotals: [],
            paymentSummary: { lines: [], totalIncl: 0, orderCount: 0 },
            meta: { from: reqFrom, to: reqTo, orderCount: 0 },
          })
        } else {
          setData(applyStoredCostsToSalesReportPayload(tenant, json))
        }
      } catch (e) {
        if (gen !== loadGenRef.current) return
        if (e instanceof Error && e.name === 'AbortError') return
        const network =
          e instanceof TypeError &&
          (e.message === 'Load failed' || e.message === 'Failed to fetch')
        setError(
          network ? t('salesReport.errorLoadNetwork') : e instanceof Error ? e.message : t('salesReport.errorLoad'),
        )
        setData(null)
      } finally {
        if (gen === loadGenRef.current) setLoading(false)
      }
    },
    [tenant, from, to, dimension, vatFilter, t, periodAnchorReady],
  )

  useEffect(() => {
    if (!periodAnchorReady) return
    const ac = new AbortController()
    const timeout = window.setTimeout(() => ac.abort(), 55_000)
    queueMicrotask(() => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur()
      }
      void (async () => {
        await flushPendingSalesReportCostSaves()
        await load(ac.signal)
      })()
    })
    return () => {
      window.clearTimeout(timeout)
      ac.abort()
    }
  }, [load, periodAnchorReady])

  const vatLabel = useMemo(() => {
    if (vatFilter === 'all') return t('salesReport.filters.vatAll')
    return `BTW ${vatFilter}%`
  }, [vatFilter, t])

  const cycleVat = (dir: -1 | 1) => {
    const order: SalesReportVatFilter[] = ['all', ...SALES_REPORT_VAT_STEPS]
    const idx = order.indexOf(vatFilter)
    const next = order[(idx + dir + order.length) % order.length]
    setVatFilter(next)
  }

  const patchProductCost = useCallback((productId: string, purchase: number | null, margin: number | null) => {
    setData((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        rows: prev.rows.map((r) =>
          r.productId === productId
            ? { ...r, purchaseUnitPrice: purchase, marginPerUnit: margin }
            : r,
        ),
      }
    })
  }, [])

  const purchaseMarginTotals = useMemo(
    () => sumSalesReportPurchaseAndMarginTotals(data?.rows ?? []),
    [data?.rows],
  )

  const profitTotal = useMemo(
    () => sumSalesReportProfitTotal(data?.rows ?? []),
    [data?.rows],
  )

  const sortedRows = useMemo(() => {
    if (!data?.rows.length) return []
    const keyOf = (row: SalesReportMoneyRow): number | string => {
      switch (sortKey) {
        case 'label':
          return row.label.toLowerCase()
        case 'sales':
          return row.salesIncl
        case 'gross':
          return row.grossIncl
        case 'net':
          return row.netExcl
        case 'catalogUnit':
          return row.catalogUnitPrice ?? -1
        case 'avgUnit':
          return row.avgSaleUnitPrice ?? -1
        case 'purchaseUnit':
          return row.purchaseUnitPrice ?? -1
        case 'marginUnit':
          return row.marginPerUnit ?? -1
        case 'quantity':
          return row.quantity
        case 'profit':
          return (
            salesReportProfitForProductRow(row) ?? -1
          )
        default:
          return row.grossIncl
      }
    }
    const copy = [...data.rows]
    copy.sort((a, b) => {
      const av = keyOf(a)
      const bv = keyOf(b)
      if (typeof av === 'string' && typeof bv === 'string') {
        return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av)
      }
      return sortDir === 'asc' ? Number(av) - Number(bv) : Number(bv) - Number(av)
    })
    return copy
  }, [data?.rows, sortKey, sortDir])

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(key)
      setSortDir('desc')
    }
  }

  const pdfLabels = useMemo(
    () => ({
      product: t('salesReport.cols.product'),
      sales: t('salesReport.cols.sales'),
      gross: t('salesReport.cols.gross'),
      net: t('salesReport.cols.net'),
      catalogUnit: t('salesReport.cols.catalogUnit'),
      avgUnit: t('salesReport.cols.avgUnit'),
      purchaseUnit: t('salesReport.cols.purchaseUnit'),
      purchaseTotal: t('salesReport.cols.purchaseTotal'),
      marginUnit: t('salesReport.cols.marginUnit'),
      marginTotal: t('salesReport.cols.marginTotal'),
      quantity: t('salesReport.cols.quantity'),
      profit: t('salesReport.cols.profit'),
      vatSection: t('salesReport.vatSubtotals.title'),
      vatRate: t('salesReport.vatSubtotals.rate'),
      paymentsSection: t('salesReport.payments.title'),
      paymentMethod: t('salesReport.payments.method'),
      paymentOrders: t('salesReport.payments.receipts'),
      paymentAmount: t('salesReport.payments.amount'),
    }),
    [t],
  )

  const exportBlob = async (format: 'csv' | 'pdf') => {
  if (format === 'pdf') {
      if (loading || !data || data.meta.from !== from || data.meta.to !== to) {
        setError(t('salesReport.pdfWaitForLoad'))
        return
      }
      setPdfExporting(true)
      setError('')
      try {
        await downloadSalesReportPdf(
          data,
          salesReportPdfFilename(from, to),
          t('salesReport.title'),
          vatLabel,
          pdfLabels,
        )
      } catch {
        setError(t('salesReport.pdfExportFailed'))
      } finally {
        setPdfExporting(false)
      }
      return
    }

    const filename = `vysion-verkooprapport-${from}-${to}.csv`
    try {
      const res = await authFetch(
        `/api/reports/sales?${new URLSearchParams({
          tenantSlug: tenant,
          from,
          to,
          dimension,
          vat: String(vatFilter),
          timeGrain: 'total',
          format: 'csv',
        }).toString()}`,
      )
      if (!res.ok) {
        const errJson = (await res.json().catch(() => null)) as { error?: string } | null
        throw new Error(errJson?.error || t('salesReport.errorLoad'))
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      const network =
        e instanceof TypeError &&
        (e.message === 'Load failed' || e.message === 'Failed to fetch')
      setError(network ? t('salesReport.errorLoadNetwork') : e instanceof Error ? e.message : t('salesReport.errorLoad'))
    }
  }

  const printReport = () => {
    window.print()
  }

  const showProductCols = dimension === 'products'
  const showQuantityCol = dimension === 'products'

  return (
    <div className="sales-report-page min-h-full bg-[#f3f4f6] px-2 py-5 sm:px-4 sm:py-7 print:bg-white print:px-2 md:-mx-2 md:px-4">
      <div className="mx-auto w-full max-w-[min(100%,1760px)]">
        <div className="flex flex-wrap items-start justify-between gap-4 print:hidden">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#111827]">
              {t('salesReport.title')}
            </h1>
            <p className="mt-1 text-sm text-[#374151]">
              <span className="text-[#6b7280]">{t('salesReport.period.reportLabel')}</span>{' '}
              <span className="font-semibold capitalize text-[#111827]">{selectedPeriodLabel}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="rounded border border-[#e5e7eb] bg-white px-2.5 py-2 text-[#374151] hover:bg-[#f9fafb]"
              onClick={() => printReport()}
              title={t('salesReport.actions.print')}
            >
              …
            </button>
            <button
              type="button"
              className="rounded border border-[#e5e7eb] bg-white px-2.5 py-2 text-[#374151] hover:bg-[#f9fafb]"
              onClick={() => void exportBlob('csv')}
              title={t('salesReport.actions.export')}
            >
              ↓
            </button>
            <button
              type="button"
              className="rounded border border-[#e5e7eb] bg-white px-3 py-2 text-sm font-medium text-[#374151] hover:bg-[#f9fafb] disabled:opacity-50"
              onClick={() => void exportBlob('pdf')}
              title={t('salesReport.actions.pdf')}
              disabled={pdfExporting || loading}
            >
              {pdfExporting ? t('salesReport.pdfExporting') : 'PDF'}
            </button>
            <button
              type="button"
              className="rounded border border-[#d1d5db] bg-white px-4 py-2 text-sm font-medium text-[#4f46e5]"
            >
              {t('salesReport.actions.cancel')}
            </button>
            <button
              type="button"
              className="rounded bg-[#4f46e5] px-4 py-2 text-sm font-medium text-white hover:bg-[#4338ca]"
            >
              {t('salesReport.actions.saveView')}
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2 print:hidden">
          <div className="rounded-md border-2 border-[#4f46e5] bg-[#eef2ff] px-3 py-2 text-sm text-[#111827]">
            <span className="font-medium text-[#3730a3]">{t('salesReport.period.reportLabel')}</span>
            <span className="ml-2 font-semibold capitalize">{selectedPeriodLabel}</span>
          </div>
          <div className="rounded-md border border-[#d1d5db] bg-white px-3 py-2 text-sm text-[#111827]">
            <span className="text-[#6b7280]">{t('salesReport.period.fiscalTodayHint')}</span>
            <span className="ml-2 font-medium capitalize">{formatSalesReportBelgiumDate(businessToday)}</span>
          </div>
          <input
            type="date"
            value={pickDate}
            onChange={(e) => setPickDate(e.target.value || businessToday)}
            className="rounded-md border border-[#d1d5db] bg-white px-3 py-2 text-sm text-[#374151]"
            aria-label={t('salesReport.period.pickDate')}
          />
          {(
            [
              ['today', 'salesReport.period.today'],
              ['week', 'salesReport.period.week'],
              ['month', 'salesReport.period.month'],
            ] as const
          ).map(([mode, labelKey]) => (
            <button
              key={mode}
              type="button"
              onClick={() => selectPeriodMode(mode)}
              className={`rounded-full border px-3 py-1.5 text-sm ${
                periodMode === mode
                  ? 'border-[#4f46e5] bg-[#eef2ff] font-medium text-[#3730a3]'
                  : 'border-[#d1d5db] bg-white text-[#374151] hover:border-[#9ca3af]'
              }`}
            >
              {t(labelKey)}
            </button>
          ))}
          <div className="inline-flex items-center rounded-full border border-[#d1d5db] bg-white text-sm text-[#111827]">
            <button
              type="button"
              className="px-2 py-1.5 text-[#4f46e5] hover:bg-[#f9fafb]"
              onClick={() => cycleVat(-1)}
              aria-label={t('salesReport.filters.vatPrev')}
            >
              ‹
            </button>
            <span className="border-x border-[#e5e7eb] px-3 py-1.5 font-medium">{vatLabel}</span>
            <button
              type="button"
              className="px-2 py-1.5 text-[#4f46e5] hover:bg-[#f9fafb]"
              onClick={() => cycleVat(1)}
              aria-label={t('salesReport.filters.vatNext')}
            >
              ›
            </button>
          </div>
          {data?.paymentSummary && data.paymentSummary.lines.length > 0 ? (
            <div className="rounded-md border border-[#d1d5db] bg-white px-3 py-2 text-sm text-[#111827] print:hidden">
              <span className="text-[#6b7280]">{t('salesReport.payments.boxLabel')}</span>
              <span className="ml-2 font-semibold">
                {formatSalesReportEuro(data.paymentSummary.totalIncl)}
              </span>
              <span className="ml-2 text-[#6b7280]">
                ·{' '}
                {data.paymentSummary.lines
                  .slice(0, 4)
                  .map((l) =>
                    l.key === 'jeton' && l.jetonPieces != null
                      ? `${l.label} ${l.jetonPieces.toLocaleString('nl-BE')} st.`
                      : `${l.label} ${formatSalesReportEuro(l.amountIncl)}`,
                  )
                  .join(' · ')}
                {data.paymentSummary.lines.length > 4
                  ? ` · +${data.paymentSummary.lines.length - 4}`
                  : ''}
              </span>
            </div>
          ) : null}
        </div>

        <div className="mt-6 rounded-sm border border-[#e5e7eb] bg-white pb-6 shadow-sm print:border-0 print:shadow-none">
          {error ? (
            <p className="px-4 py-8 text-sm text-red-600">{error}</p>
          ) : loading && !data ? (
            <p className="px-4 py-12 text-sm text-[#6b7280]">
              {from !== to ? t('salesReport.loadingLongPeriod') : t('salesReport.loading')}
            </p>
          ) : (
            <>
              {loading ? (
                <p className="border-b border-[#e5e7eb] bg-[#fffbeb] px-4 py-2 text-sm text-[#92400e]">
                  {from !== to ? t('salesReport.loadingLongPeriod') : t('salesReport.loading')}
                </p>
              ) : null}
              <div className="overflow-x-auto pb-2">
                <table className="w-full min-w-[1020px] border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#f9fafb] text-left text-[#374151]">
                      <Th
                        label={t('salesReport.cols.product')}
                        sortable
                        onSort={() => toggleSort('label')}
                      />
                      {columns.sales ? (
                        <Th
                          label={t('salesReport.cols.sales')}
                          sortable
                          align="right"
                          onSort={() => toggleSort('sales')}
                        />
                      ) : null}
                      {columns.gross ? (
                        <Th
                          label={t('salesReport.cols.gross')}
                          sortable
                          align="right"
                          onSort={() => toggleSort('gross')}
                        />
                      ) : null}
                      {columns.net ? (
                        <Th
                          label={t('salesReport.cols.net')}
                          sortable
                          align="right"
                          onSort={() => toggleSort('net')}
                        />
                      ) : null}
                      {showProductCols && columns.catalogUnit ? (
                        <Th label={t('salesReport.cols.catalogUnit')} align="right" />
                      ) : null}
                      {showProductCols && columns.avgUnit ? (
                        <Th label={t('salesReport.cols.avgUnit')} align="right" />
                      ) : null}
                      {showProductCols && columns.purchaseUnit ? (
                        <Th label={t('salesReport.cols.purchaseUnit')} align="right" />
                      ) : null}
                      {showProductCols && columns.purchaseTotal ? (
                        <Th label={t('salesReport.cols.purchaseTotal')} align="right" />
                      ) : null}
                      {showProductCols && columns.marginUnit ? (
                        <Th label={t('salesReport.cols.marginUnit')} align="right" />
                      ) : null}
                      {showProductCols && columns.marginTotal ? (
                        <Th label={t('salesReport.cols.marginTotal')} align="right" />
                      ) : null}
                      {showQuantityCol && columns.quantity ? (
                        <Th
                          label={t('salesReport.cols.quantity')}
                          sortable
                          align="right"
                          onSort={() => toggleSort('quantity')}
                        />
                      ) : null}
                      {showProductCols && columns.profit ? (
                        <Th
                          label={t('salesReport.cols.profit')}
                          sortable
                          align="right"
                          onSort={() => toggleSort('profit')}
                        />
                      ) : null}
                      <th className="w-10 border-b border-[#e5e7eb] print:hidden">
                        <button
                          type="button"
                          className="px-2 py-3 text-[#4f46e5]"
                          onClick={() => setShowColumnMenu((v) => !v)}
                          aria-label={t('salesReport.cols.toggle')}
                        >
                          ≡
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedRows.map((row) => (
                      <tr key={row.key} className="border-b border-[#f3f4f6] text-[#111827]">
                        <td className="px-4 py-3 font-normal">{row.label}</td>
                        {columns.sales ? (
                          <td className="px-4 py-3 text-right">{formatSalesReportEuro(row.salesIncl)}</td>
                        ) : null}
                        {columns.gross ? (
                          <td className="px-4 py-3 text-right">{formatSalesReportEuro(row.grossIncl)}</td>
                        ) : null}
                        {columns.net ? (
                          <td className="px-4 py-3 text-right">{formatSalesReportEuro(row.netExcl)}</td>
                        ) : null}
                        {showProductCols && columns.catalogUnit ? (
                          <td className="px-4 py-3 text-right">
                            {row.catalogUnitPrice != null
                              ? formatSalesReportEuro(row.catalogUnitPrice)
                              : '—'}
                          </td>
                        ) : null}
                        {showProductCols && columns.avgUnit ? (
                          <td className="px-4 py-3 text-right">
                            {row.avgSaleUnitPrice != null
                              ? formatSalesReportEuro(row.avgSaleUnitPrice)
                              : '—'}
                          </td>
                        ) : null}
                        {showProductCols && columns.purchaseUnit ? (
                          <td className="px-4 py-3 text-right">
                            {row.productId && dimension === 'products' ? (
                              <PurchasePriceCell
                                tenant={tenant}
                                productId={row.productId}
                                value={row.purchaseUnitPrice}
                                avgSaleUnitPrice={row.avgSaleUnitPrice}
                                onSaved={patchProductCost}
                              />
                            ) : row.purchaseUnitPrice != null ? (
                              formatSalesReportEuro(row.purchaseUnitPrice)
                            ) : (
                              '—'
                            )}
                          </td>
                        ) : null}
                        {showProductCols && columns.purchaseTotal ? (
                          <td className="px-4 py-3 text-right">
                            {(() => {
                              const total = salesReportPurchaseLineTotal(
                                row.purchaseUnitPrice,
                                row.quantity,
                              )
                              return total != null ? formatSalesReportEuro(total) : '—'
                            })()}
                          </td>
                        ) : null}
                        {showProductCols && columns.marginUnit ? (
                          <td className="px-4 py-3 text-right">
                            {row.marginPerUnit != null
                              ? formatSalesReportEuro(row.marginPerUnit)
                              : '—'}
                          </td>
                        ) : null}
                        {showProductCols && columns.marginTotal ? (
                          <td className="px-4 py-3 text-right">
                            {(() => {
                              const total = salesReportMarginLineTotal(
                                row.marginPerUnit,
                                row.quantity,
                              )
                              return total != null ? formatSalesReportEuro(total) : '—'
                            })()}
                          </td>
                        ) : null}
                        {showQuantityCol && columns.quantity ? (
                          <td className="px-4 py-3 text-right">{row.quantity}</td>
                        ) : null}
                        {showProductCols && columns.profit ? (
                          <td className="px-4 py-3 text-right">
                            {(() => {
                              const p = salesReportProfitForProductRow(row)
                              return p != null ? formatSalesReportEuro(p) : '—'
                            })()}
                          </td>
                        ) : null}
                        <td className="print:hidden" />
                      </tr>
                    ))}
                    {data?.totals ? (
                      <tr className="border-t border-[#e5e7eb] bg-[#fafafa] font-semibold">
                        <td className="px-4 py-3">{data.totals.label}</td>
                        {columns.sales ? (
                          <td className="px-4 py-3 text-right">
                            {formatSalesReportEuro(data.totals.salesIncl)}
                          </td>
                        ) : null}
                        {columns.gross ? (
                          <td className="px-4 py-3 text-right">
                            {formatSalesReportEuro(data.totals.grossIncl)}
                          </td>
                        ) : null}
                        {columns.net ? (
                          <td className="px-4 py-3 text-right">
                            {formatSalesReportEuro(data.totals.netExcl)}
                          </td>
                        ) : null}
                        {showProductCols && columns.catalogUnit ? <td className="px-4 py-3" /> : null}
                        {showProductCols && columns.avgUnit ? <td className="px-4 py-3" /> : null}
                        {showProductCols && columns.purchaseUnit ? <td className="px-4 py-3" /> : null}
                        {showProductCols && columns.purchaseTotal ? (
                          <td className="px-4 py-3 text-right">
                            {purchaseMarginTotals.purchaseTotal != null
                              ? formatSalesReportEuro(purchaseMarginTotals.purchaseTotal)
                              : '—'}
                          </td>
                        ) : null}
                        {showProductCols && columns.marginUnit ? <td className="px-4 py-3" /> : null}
                        {showProductCols && columns.marginTotal ? (
                          <td className="px-4 py-3 text-right">
                            {purchaseMarginTotals.marginTotal != null
                              ? formatSalesReportEuro(purchaseMarginTotals.marginTotal)
                              : '—'}
                          </td>
                        ) : null}
                        {showQuantityCol && columns.quantity ? (
                          <td className="px-4 py-3 text-right">{data.totals.quantity}</td>
                        ) : null}
                        {showProductCols && columns.profit ? (
                          <td className="px-4 py-3 text-right">
                            {profitTotal != null ? formatSalesReportEuro(profitTotal) : '—'}
                          </td>
                        ) : null}
                        <td className="print:hidden" />
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>

              {showColumnMenu ? (
                <ColumnMenu
                  columns={columns}
                  setColumns={setColumns}
                  showProductCols={showProductCols}
                  showQuantityCol={showQuantityCol}
                  t={t}
                  onClose={() => setShowColumnMenu(false)}
                />
              ) : null}

              {data?.paymentSummary?.lines?.length ? (
                <div className="border-t border-[#e5e7eb] px-4 py-4">
                  <h3 className="mb-2 text-sm font-semibold text-[#111827]">
                    {t('salesReport.payments.title')}
                  </h3>
                  <table className="w-full max-w-lg text-sm">
                    <thead>
                      <tr className="text-left text-[#6b7280]">
                        <th className="pb-1 font-medium">{t('salesReport.payments.method')}</th>
                        <th className="pb-1 text-right font-medium">{t('salesReport.payments.receipts')}</th>
                        <th className="pb-1 text-right font-medium">{t('salesReport.payments.amount')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.paymentSummary.lines.map((line) => (
                        <tr key={line.key} className="border-t border-[#f3f4f6]">
                          <td className="py-2">{line.label}</td>
                          <td className="py-2 text-right tabular-nums">{line.orderCount}</td>
                          <td className="py-2 text-right tabular-nums">
                            {line.key === 'jeton' && line.jetonPieces != null ? (
                              line.jetonPieces > 0 ? (
                                line.jetonPieces.toLocaleString('nl-BE')
                              ) : (
                                <span className="text-[#9ca3af]">0</span>
                              )
                            ) : (
                              formatSalesReportEuro(line.amountIncl)
                            )}
                          </td>
                        </tr>
                      ))}
                      <tr className="border-t border-[#e5e7eb] font-semibold text-[#111827]">
                        <td className="py-2">{t('salesReport.payments.total')}</td>
                        <td className="py-2 text-right tabular-nums">{data.paymentSummary.orderCount}</td>
                        <td className="py-2 text-right tabular-nums">
                          {formatSalesReportEuro(data.paymentSummary.totalIncl)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              ) : null}

              {data?.vatSubtotals?.length ? (
                <div className="border-t border-[#e5e7eb] px-4 py-4">
                  <h3 className="mb-2 text-sm font-semibold text-[#111827]">
                    {t('salesReport.vatSubtotals.title')}
                  </h3>
                  <table className="w-full max-w-xl text-sm">
                    <thead>
                      <tr className="text-left text-[#6b7280]">
                        <th className="pb-1 font-medium">{t('salesReport.vatSubtotals.rate')}</th>
                        <th className="pb-1 text-right font-medium">{t('salesReport.cols.gross')}</th>
                        <th className="pb-1 text-right font-medium">{t('salesReport.cols.net')}</th>
                        <th className="pb-1 text-right font-medium">{t('salesReport.cols.quantity')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.vatSubtotals.map((v) => (
                        <tr key={v.vatRate} className="border-t border-[#f3f4f6]">
                          <td className="py-2">{v.vatRate}%</td>
                          <td className="py-2 text-right">{formatSalesReportEuro(v.grossIncl)}</td>
                          <td className="py-2 text-right">{formatSalesReportEuro(v.netExcl)}</td>
                          <td className="py-2 text-right">{v.quantity}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </>
          )}
        </div>

      </div>
    </div>
  )
}

const PurchasePriceCell = memo(function PurchasePriceCell({
  tenant,
  productId,
  value,
  avgSaleUnitPrice,
  onSaved,
}: {
  tenant: string
  productId: string
  value: number | null
  avgSaleUnitPrice: number | null
  onSaved: (productId: string, purchase: number | null, margin: number | null) => void
}) {
  const { t } = useLanguage()
  const [draft, setDraft] = useState(() => formatMenuProductCostDraft(value))
  const [saving, setSaving] = useState(false)
  const draftRef = useRef(draft)
  const savedCostRef = useRef<number | null>(value)
  const persistInFlightRef = useRef<Promise<void> | null>(null)

  useEffect(() => {
    draftRef.current = draft
  }, [draft])

  useEffect(() => {
    const stored = readSalesReportStoredProductCost(tenant, productId)
    const effective = value ?? (stored !== undefined ? stored : null)
    setDraft(formatMenuProductCostDraft(effective))
    savedCostRef.current = effective
    if (stored !== undefined && (value == null || Math.abs((value ?? 0) - (stored ?? 0)) > 0.005)) {
      applyParsedToRow(stored)
    }
  }, [productId, value, tenant])

  const costsEqual = (a: number | null, b: number | null) =>
    (a == null && b == null) || (a != null && b != null && Math.abs(a - b) < 0.005)

  const applyParsedToRow = (parsed: number | null) => {
    const margin = salesReportMarginPerUnit(avgSaleUnitPrice, parsed)
    onSaved(productId, parsed, margin)
  }

  const persistCost = useCallback(
    async (parsed: number | null) => {
      if (costsEqual(parsed, savedCostRef.current)) return
      if (persistInFlightRef.current) {
        await persistInFlightRef.current
        if (costsEqual(parsed, savedCostRef.current)) return
      }
      writeSalesReportStoredProductCost(tenant, productId, parsed)
      savedCostRef.current = parsed
      applyParsedToRow(parsed)

      setSaving(true)
      const job = (async () => {
        try {
          const res = await authFetch('/api/reports/sales/product-cost', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              tenantSlug: tenant,
              productId,
              costPrice: parsed,
            }),
          })
          const json = (await res.json()) as { error?: string }
          if (!res.ok) throw new Error(json.error || t('salesReport.purchaseSaveError'))
        } catch {
          /* lokale store + rij blijven staan; API kan later opnieuw */
        } finally {
          setSaving(false)
          persistInFlightRef.current = null
        }
      })()
      trackSalesReportCostSave(job)
      persistInFlightRef.current = job
      await job
    },
    [tenant, productId, avgSaleUnitPrice, onSaved, t],
  )

  useEffect(() => {
    const parsed = parseMenuProductCostPrice(draft)
    if (parsed === 'invalid') return
    if (costsEqual(parsed, savedCostRef.current)) return
    const timer = window.setTimeout(() => void persistCost(parsed), 400)
    return () => clearTimeout(timer)
  }, [draft, persistCost])

  useEffect(() => {
    return () => {
      const parsed = parseMenuProductCostPrice(draftRef.current)
      if (parsed === 'invalid') return
      if (costsEqual(parsed, savedCostRef.current)) return
      void persistCost(parsed)
    }
  }, [persistCost])

  const commit = async () => {
    const parsed = parseMenuProductCostPrice(draft)
    if (parsed === 'invalid') {
      setDraft(formatMenuProductCostDraft(savedCostRef.current))
      applyParsedToRow(savedCostRef.current)
      return
    }
    if (costsEqual(parsed, savedCostRef.current)) {
      setDraft(formatMenuProductCostDraft(savedCostRef.current))
      return
    }
    await persistCost(parsed)
  }

  const printLabel =
    value != null ? formatSalesReportEuro(value) : '—'

  return (
    <>
      <span className="hidden print:inline">{printLabel}</span>
      <input
        type="text"
        inputMode="decimal"
        className="w-[5.5rem] rounded border border-[#e5e7eb] bg-white px-2 py-1 text-right text-sm tabular-nums outline-none focus:border-[#4f46e5] focus:ring-1 focus:ring-[#4f46e5] print:hidden disabled:opacity-60"
        placeholder={t('salesReport.cols.purchasePlaceholder')}
        aria-label={t('salesReport.cols.purchaseUnit')}
        value={draft}
        disabled={saving}
        onChange={(e) => {
          const next = e.target.value
          setDraft(next)
          const parsed = parseMenuProductCostPrice(next)
          if (parsed === 'invalid') return
          writeSalesReportStoredProductCost(tenant, productId, parsed)
          applyParsedToRow(parsed)
        }}
        onBlur={() => void commit()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.currentTarget.blur()
          }
        }}
      />
    </>
  )
})

function Th({
  label,
  sortable,
  align = 'left',
  onSort,
}: {
  label: string
  sortable?: boolean
  align?: 'left' | 'right'
  onSort?: () => void
}) {
  return (
    <th
      className={`border-b border-[#e5e7eb] px-4 py-3 font-medium ${
        align === 'right' ? 'text-right' : 'text-left'
      }`}
    >
      <button
        type="button"
        className={`inline-flex items-center gap-1 ${sortable ? 'hover:text-[#111827]' : ''}`}
        onClick={sortable ? onSort : undefined}
        disabled={!sortable}
      >
        <span>{label}</span>
        {sortable ? <span className="text-[10px] text-[#9ca3af]">↕</span> : null}
      </button>
    </th>
  )
}

function ColumnMenu({
  columns,
  setColumns,
  showProductCols,
  showQuantityCol,
  t,
  onClose,
}: {
  columns: Record<ColumnId, boolean>
  setColumns: Dispatch<SetStateAction<Record<ColumnId, boolean>>>
  showProductCols: boolean
  showQuantityCol: boolean
  t: (k: string) => string
  onClose: () => void
}) {
  const entries: { id: ColumnId; label: string; productOnly?: boolean }[] = [
    { id: 'sales', label: t('salesReport.cols.sales') },
    { id: 'gross', label: t('salesReport.cols.gross') },
    { id: 'net', label: t('salesReport.cols.net') },
    { id: 'catalogUnit', label: t('salesReport.cols.catalogUnit'), productOnly: true },
    { id: 'avgUnit', label: t('salesReport.cols.avgUnit'), productOnly: true },
    { id: 'purchaseUnit', label: t('salesReport.cols.purchaseUnit'), productOnly: true },
    { id: 'purchaseTotal', label: t('salesReport.cols.purchaseTotal'), productOnly: true },
    { id: 'marginUnit', label: t('salesReport.cols.marginUnit'), productOnly: true },
    { id: 'marginTotal', label: t('salesReport.cols.marginTotal'), productOnly: true },
    { id: 'quantity', label: t('salesReport.cols.quantity') },
    { id: 'profit', label: t('salesReport.cols.profit'), productOnly: true },
  ]
  return (
    <div className="border-t border-[#e5e7eb] bg-[#fafafa] px-4 py-3 print:hidden">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-medium">{t('salesReport.cols.toggle')}</span>
        <button type="button" className="text-sm text-[#4f46e5]" onClick={onClose}>
          {t('salesReport.close')}
        </button>
      </div>
      <div className="flex flex-wrap gap-3">
        {entries.map((e) => {
          if (e.productOnly && !showProductCols) return null
          if (e.id === 'quantity' && !showQuantityCol) return null
          return (
            <label key={e.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={columns[e.id]}
                onChange={() => setColumns((c) => ({ ...c, [e.id]: !c[e.id] }))}
              />
              {e.label}
            </label>
          )
        })}
      </div>
    </div>
  )
}
