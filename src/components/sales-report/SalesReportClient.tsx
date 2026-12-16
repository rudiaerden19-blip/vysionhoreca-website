'use client'

import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { adminDb } from '@/lib/admin-db-client'
import { authFetch } from '@/lib/auth-headers'
import { getBelgiumDateString } from '@/lib/belgium-date-bounds'
import { formatSalesReportEuro, formatSalesReportPct } from '@/lib/sales-report/format'
import { periodRangeForPreset } from '@/lib/sales-report/period'
import {
  SALES_REPORT_VAT_STEPS,
  type SalesReportDimension,
  type SalesReportMoneyRow,
  type SalesReportPayload,
  type SalesReportPeriodPreset,
  type SalesReportTimeGrain,
  type SalesReportVatFilter,
} from '@/lib/sales-report/types'
import { useLanguage } from '@/i18n'

type ColumnId =
  | 'label'
  | 'pctGross'
  | 'pctOrders'
  | 'pctSales'
  | 'sales'
  | 'gross'
  | 'net'
  | 'catalogUnit'
  | 'avgUnit'
  | 'purchaseUnit'
  | 'marginUnit'
  | 'quantity'

type SortKey = ColumnId
type SortDir = 'asc' | 'desc'

const DIMENSION_TABS: { id: SalesReportDimension; ready: boolean }[] = [
  { id: 'revenue_groups', ready: true },
  { id: 'statistics_groups', ready: false },
  { id: 'order_profiles', ready: false },
  { id: 'floor_plans', ready: false },
  { id: 'configurations', ready: false },
  { id: 'devices', ready: false },
  { id: 'payments', ready: false },
  { id: 'shifts', ready: false },
  { id: 'products', ready: true },
]

const VIEW_TABS: { id: SalesReportPeriodPreset; labelKey: string }[] = [
  { id: 'ytd', labelKey: 'salesReport.views.standard' },
  { id: 'weekends_this_year', labelKey: 'salesReport.views.weekendsYear' },
  { id: 'weekends_vs_last_year', labelKey: 'salesReport.views.weekendsVs' },
  { id: 'vs_last_year', labelKey: 'salesReport.views.vsLastYear' },
]

type StaffOption = { id: string; name: string }

export function SalesReportClient({ tenant }: { tenant: string }) {
  const { t } = useLanguage()
  const today = getBelgiumDateString()
  const [viewPreset, setViewPreset] = useState<SalesReportPeriodPreset>('ytd')
  const [periodLabel, setPeriodLabel] = useState(periodRangeForPreset('ytd', today).label)
  const [rangeFrom, setRangeFrom] = useState(periodRangeForPreset('ytd', today).from)
  const [rangeTo, setRangeTo] = useState(periodRangeForPreset('ytd', today).to)
  const [dimension, setDimension] = useState<SalesReportDimension>('revenue_groups')
  const [vatFilter, setVatFilter] = useState<SalesReportVatFilter>('all')
  const [staffId, setStaffId] = useState<string>('all')
  const [weekday, setWeekday] = useState<string>('all')
  const [timeGrain, setTimeGrain] = useState<SalesReportTimeGrain>('total')
  const [singleDate, setSingleDate] = useState(today)
  const [useSingleDate, setUseSingleDate] = useState(false)
  const from = useSingleDate ? singleDate : rangeFrom
  const to = useSingleDate ? singleDate : rangeTo
  const effectiveTimeGrain: SalesReportTimeGrain = useSingleDate ? 'day' : timeGrain
  const [staffOptions, setStaffOptions] = useState<StaffOption[]>([])
  const [data, setData] = useState<SalesReportPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('gross')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [showColumnMenu, setShowColumnMenu] = useState(false)
  const [columns, setColumns] = useState<Record<ColumnId, boolean>>({
    label: true,
    pctGross: true,
    pctOrders: true,
    pctSales: true,
    sales: true,
    gross: true,
    net: true,
    catalogUnit: true,
    avgUnit: true,
    purchaseUnit: true,
    marginUnit: true,
    quantity: true,
  })

  useEffect(() => {
    void (async () => {
      const res = await adminDb.select<Array<{ id?: string; name?: string }>>('staff', {
        tenantSlug: tenant,
        select: 'id, name',
      })
      if (!res.ok || !Array.isArray(res.data)) {
        setStaffOptions([])
        return
      }
      setStaffOptions(
        res.data.map((s) => ({
          id: String(s.id),
          name: String(s.name || 'Medewerker'),
        })),
      )
    })()
  }, [tenant])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const qs = new URLSearchParams({
        tenantSlug: tenant,
        from,
        to,
        dimension,
        vat: String(vatFilter),
        timeGrain: effectiveTimeGrain,
      })
      if (staffId !== 'all') qs.set('staffId', staffId)
      if (weekday !== 'all') qs.set('weekday', weekday)
      const res = await authFetch(`/api/reports/sales?${qs.toString()}`)
      const json = (await res.json()) as SalesReportPayload & { error?: string; comingSoon?: boolean }
      if (!res.ok) throw new Error(json.error || t('salesReport.errorLoad'))
      if (json.comingSoon) {
        setData({
          rows: [],
          totals: {
            key: 'total',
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
          meta: { from, to, orderCount: 0 },
        })
      } else {
        setData(json)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t('salesReport.errorLoad'))
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [tenant, from, to, dimension, vatFilter, staffId, weekday, effectiveTimeGrain, t])

  useEffect(() => {
    void load()
  }, [load])

  const applyView = (preset: SalesReportPeriodPreset) => {
    setViewPreset(preset)
    const range = periodRangeForPreset(preset, today)
    setRangeFrom(range.from)
    setRangeTo(range.to)
    setPeriodLabel(range.label)
    setUseSingleDate(false)
  }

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

  const sortedRows = useMemo(() => {
    if (!data?.rows.length) return []
    const keyOf = (row: SalesReportMoneyRow): number | string => {
      switch (sortKey) {
        case 'label':
          return row.label.toLowerCase()
        case 'pctGross':
          return row.pctGrossShare
        case 'pctOrders':
          return row.pctOrders
        case 'pctSales':
          return row.pctQuantity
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

  const exportCsv = async () => {
    const qs = new URLSearchParams({
      tenantSlug: tenant,
      from,
      to,
      dimension,
      vat: String(vatFilter),
      timeGrain: effectiveTimeGrain,
      format: 'csv',
    })
    if (staffId !== 'all') qs.set('staffId', staffId)
    if (weekday !== 'all') qs.set('weekday', weekday)
    const res = await authFetch(`/api/reports/sales?${qs.toString()}`)
    if (!res.ok) return
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `vysion-verkooprapport-${from}-${to}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const printReport = () => {
    window.print()
  }

  const showProductCols = dimension === 'products'
  const showQuantityCol =
    dimension === 'products' || dimension === 'revenue_groups'

  return (
    <div className="sales-report-page min-h-full bg-[#f3f4f6] px-4 py-5 sm:px-8 sm:py-7 print:bg-white print:px-2">
      <div className="mx-auto max-w-[1400px]">
        <div className="flex flex-wrap items-start justify-between gap-4 print:hidden">
          <h1 className="text-2xl font-semibold tracking-tight text-[#111827]">
            {t('salesReport.title')}
          </h1>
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
              onClick={exportCsv}
              title={t('salesReport.actions.export')}
            >
              ↓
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

        <ViewTabs viewPreset={viewPreset} onSelect={applyView} t={t} />

        <div className="mt-4 flex flex-wrap items-center gap-2 print:hidden">
          <FilterPill label={t('salesReport.filters.all')} />
          <FilterPill label={periodLabel} />
          <FilterPill label={t('salesReport.filters.compare')} />
          <WeekdayPill value={weekday} onChange={setWeekday} t={t} />
          <StaffPill value={staffId} options={staffOptions} onChange={setStaffId} t={t} />
          <FilterPill label={t('salesReport.filters.shifts')} />
          <TimeBreakdownPill
            timeGrain={timeGrain}
            useSingleDate={useSingleDate}
            singleDate={singleDate}
            onCycle={(nextGrain, single) => {
              setUseSingleDate(single)
              if (single) {
                setTimeGrain('day')
              } else {
                setTimeGrain(nextGrain)
              }
            }}
            onSingleDate={setSingleDate}
            t={t}
          />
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
        </div>

        <div className="mt-6 rounded-sm border border-[#e5e7eb] bg-white shadow-sm print:border-0 print:shadow-none">
          <div className="flex flex-wrap gap-0 border-b border-[#e5e7eb] px-2 pt-1 print:hidden">
            {DIMENSION_TABS.map((tab) => {
              const active = dimension === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  disabled={!tab.ready}
                  onClick={() => tab.ready && setDimension(tab.id)}
                  className={`px-4 py-3 text-sm font-medium ${
                    active
                      ? 'border-b-2 border-[#4f46e5] text-[#111827]'
                      : tab.ready
                        ? 'text-[#6b7280] hover:text-[#111827]'
                        : 'cursor-not-allowed text-[#9ca3af]'
                  }`}
                >
                  {t(`salesReport.dimensions.${tab.id}`)}
                </button>
              )
            })}
          </div>

          {error ? (
            <p className="px-4 py-8 text-sm text-red-600">{error}</p>
          ) : loading ? (
            <p className="px-4 py-12 text-sm text-[#6b7280]">{t('salesReport.loading')}</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#f9fafb] text-left text-[#374151]">
                      <Th
                        label={t(
                          dimension === 'products'
                            ? 'salesReport.cols.product'
                            : 'salesReport.cols.revenueGroup',
                        )}
                        sortable
                        onSort={() => toggleSort('label')}
                      />
                      {columns.pctGross ? (
                        <Th
                          label={t('salesReport.cols.pctGross')}
                          sortable
                          align="right"
                          onSort={() => toggleSort('pctGross')}
                        />
                      ) : null}
                      {columns.pctOrders ? (
                        <Th
                          label={t('salesReport.cols.pctOrders')}
                          sortable
                          align="right"
                          onSort={() => toggleSort('pctOrders')}
                        />
                      ) : null}
                      {columns.pctSales ? (
                        <Th
                          label={t('salesReport.cols.pctSales')}
                          sortable
                          align="right"
                          onSort={() => toggleSort('pctSales')}
                        />
                      ) : null}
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
                      {showProductCols && columns.marginUnit ? (
                        <Th label={t('salesReport.cols.marginUnit')} align="right" />
                      ) : null}
                      {showQuantityCol && columns.quantity ? (
                        <Th
                          label={t('salesReport.cols.quantity')}
                          sortable
                          align="right"
                          onSort={() => toggleSort('quantity')}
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
                        {columns.pctGross ? (
                          <td className="px-4 py-3 text-right">{formatSalesReportPct(row.pctGrossShare)}</td>
                        ) : null}
                        {columns.pctOrders ? (
                          <td className="px-4 py-3 text-right">{formatSalesReportPct(row.pctOrders)}</td>
                        ) : null}
                        {columns.pctSales ? (
                          <td className="px-4 py-3 text-right">{formatSalesReportPct(row.pctQuantity)}</td>
                        ) : null}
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
                            {row.purchaseUnitPrice != null
                              ? formatSalesReportEuro(row.purchaseUnitPrice)
                              : '—'}
                          </td>
                        ) : null}
                        {showProductCols && columns.marginUnit ? (
                          <td className="px-4 py-3 text-right">
                            {row.marginPerUnit != null
                              ? formatSalesReportEuro(row.marginPerUnit)
                              : '—'}
                          </td>
                        ) : null}
                        {showQuantityCol && columns.quantity ? (
                          <td className="px-4 py-3 text-right">{row.quantity}</td>
                        ) : null}
                        <td className="print:hidden" />
                      </tr>
                    ))}
                    {data?.totals ? (
                      <tr className="border-t border-[#e5e7eb] bg-[#fafafa] font-semibold">
                        <td className="px-4 py-3">{data.totals.label}</td>
                        {columns.pctGross ? (
                          <td className="px-4 py-3 text-right">
                            {formatSalesReportPct(data.totals.pctGrossShare)}
                          </td>
                        ) : null}
                        {columns.pctOrders ? (
                          <td className="px-4 py-3 text-right">
                            {formatSalesReportPct(data.totals.pctOrders)}
                          </td>
                        ) : null}
                        {columns.pctSales ? (
                          <td className="px-4 py-3 text-right">
                            {formatSalesReportPct(data.totals.pctQuantity)}
                          </td>
                        ) : null}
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
                        {showProductCols && columns.marginUnit ? <td className="px-4 py-3" /> : null}
                        {showQuantityCol && columns.quantity ? (
                          <td className="px-4 py-3 text-right">{data.totals.quantity}</td>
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

function TimeBreakdownPill({
  timeGrain,
  useSingleDate,
  singleDate,
  onCycle,
  onSingleDate,
  t,
}: {
  timeGrain: SalesReportTimeGrain
  useSingleDate: boolean
  singleDate: string
  onCycle: (grain: SalesReportTimeGrain, single: boolean) => void
  onSingleDate: (d: string) => void
  t: (k: string) => string
}) {
  const cycle = () => {
    if (useSingleDate) {
      onCycle('total', false)
      return
    }
    if (timeGrain === 'total') onCycle('day', false)
    else if (timeGrain === 'day') onCycle('month', false)
    else if (timeGrain === 'month') onCycle('day', true)
    else onCycle('total', false)
  }

  const label = useSingleDate
    ? t('salesReport.time.onDate')
  : timeGrain === 'day'
      ? t('salesReport.time.perDay')
      : timeGrain === 'month'
        ? t('salesReport.time.perMonth')
        : t('salesReport.time.periodTotal')

  return (
    <div className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={cycle}
        className="rounded-full border border-[#d1d5db] bg-white px-3 py-1.5 text-sm text-[#374151]"
      >
        {label}
      </button>
      {useSingleDate ? (
        <input
          type="date"
          value={singleDate}
          onChange={(e) => onSingleDate(e.target.value)}
          className="rounded-full border border-[#d1d5db] bg-white px-3 py-1.5 text-sm text-[#374151]"
        />
      ) : null}
    </div>
  )
}

function FilterPill({ label }: { label: string }) {
  return (
    <button
      type="button"
      className="rounded-full border border-[#d1d5db] bg-white px-3 py-1.5 text-sm text-[#374151] hover:border-[#9ca3af]"
    >
      {label}
    </button>
  )
}

function WeekdayPill({
  value,
  onChange,
  t,
}: {
  value: string
  onChange: (v: string) => void
  t: (k: string) => string
}) {
  const labels = [
    t('salesReport.weekdays.all'),
    t('salesReport.weekdays.mon'),
    t('salesReport.weekdays.tue'),
    t('salesReport.weekdays.wed'),
    t('salesReport.weekdays.thu'),
    t('salesReport.weekdays.fri'),
    t('salesReport.weekdays.sat'),
    t('salesReport.weekdays.sun'),
  ]
  const cycle = () => {
    const order = ['all', '0', '1', '2', '3', '4', '5', '6']
    const idx = order.indexOf(value)
    onChange(order[(idx + 1) % order.length])
  }
  const labelIdx = value === 'all' ? 0 : Number(value) + 1
  return (
    <button
      type="button"
      onClick={cycle}
      className="rounded-full border border-[#d1d5db] bg-white px-3 py-1.5 text-sm text-[#374151]"
    >
      {labels[labelIdx] || labels[0]}
    </button>
  )
}

function StaffPill({
  value,
  options,
  onChange,
  t,
}: {
  value: string
  options: StaffOption[]
  onChange: (v: string) => void
  t: (k: string) => string
}) {
  const cycle = () => {
    const order = ['all', ...options.map((o) => o.id)]
    const idx = Math.max(0, order.indexOf(value))
    onChange(order[(idx + 1) % order.length])
  }
  const label =
    value === 'all'
      ? t('salesReport.filters.staff')
      : options.find((o) => o.id === value)?.name || t('salesReport.filters.staff')
  return (
    <button
      type="button"
      onClick={cycle}
      className="rounded-full border border-[#d1d5db] bg-white px-3 py-1.5 text-sm text-[#374151]"
    >
      {label}
    </button>
  )
}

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
    { id: 'pctGross', label: t('salesReport.cols.pctGross') },
    { id: 'pctOrders', label: t('salesReport.cols.pctOrders') },
    { id: 'pctSales', label: t('salesReport.cols.pctSales') },
    { id: 'sales', label: t('salesReport.cols.sales') },
    { id: 'gross', label: t('salesReport.cols.gross') },
    { id: 'net', label: t('salesReport.cols.net') },
    { id: 'catalogUnit', label: t('salesReport.cols.catalogUnit'), productOnly: true },
    { id: 'avgUnit', label: t('salesReport.cols.avgUnit'), productOnly: true },
    { id: 'purchaseUnit', label: t('salesReport.cols.purchaseUnit'), productOnly: true },
    { id: 'marginUnit', label: t('salesReport.cols.marginUnit'), productOnly: true },
    { id: 'quantity', label: t('salesReport.cols.quantity') },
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

function ViewTabs({
  viewPreset,
  onSelect,
  t,
}: {
  viewPreset: SalesReportPeriodPreset
  onSelect: (p: SalesReportPeriodPreset) => void
  t: (k: string) => string
}) {
  return (
    <div className="mt-5 flex flex-wrap gap-6 border-b border-[#e5e7eb] print:hidden">
      {VIEW_TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onSelect(tab.id)}
          className={`pb-2 text-sm font-medium ${
            viewPreset === tab.id
              ? 'border-b-2 border-[#4f46e5] text-[#111827]'
              : 'text-[#6b7280] hover:text-[#111827]'
          }`}
        >
          {t(tab.labelKey)}
        </button>
      ))}
    </div>
  )
}