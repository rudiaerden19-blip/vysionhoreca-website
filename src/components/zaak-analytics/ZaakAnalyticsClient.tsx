'use client'

import { startTransition, useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ZaakAnalyticsComparePopover,
  ZaakAnalyticsDateRangePopover,
  ZaakAnalyticsFilterPill,
  ZaakAnalyticsIntervalPopover,
  ZaakAnalyticsWeekdayPopover,
} from '@/components/zaak-analytics/ZaakAnalyticsPopovers'
import { useLanguage } from '@/i18n'
import { fetchTenantOrdersForOmzetOverview, type Order } from '@/lib/admin-api'
import { fetchZaakAnalyticsBundle } from '@/lib/zaak-analytics/fetch-bundle'
import { fetchZaakAnalyticsRevenueGroups } from '@/lib/zaak-analytics/fetch-revenue-groups'
import {
  zaakAnalyticsPreferServerAggregate,
  type ZaakAnalyticsServerBundle,
} from '@/lib/zaak-analytics/server-bundle'
import { formatSalesReportEuro, formatSalesReportPct } from '@/lib/sales-report/format'
import {
  zaakAnalyticsComparisonRange,
  zaakAnalyticsFormatRangeShort,
  zaakAnalyticsRangeToUtc,
  zaakAnalyticsResolvePreset,
  zaakAnalyticsUnionUtc,
  type ZaakAnalyticsCompareMode,
  type ZaakAnalyticsDatePreset,
  type ZaakAnalyticsInterval,
  type ZaakAnalyticsYmdRange,
} from '@/lib/zaak-analytics/period'
import {
  formatChartAxisEuro,
  formatChartBarLabel,
  ZAAK_ANALYTICS_CHART,
} from '@/lib/zaak-analytics/chart-format'

const barValueLabel = {
  position: 'top' as const,
  fontSize: 10,
  fill: '#374151',
  fontWeight: 600,
}

function chartBarLabelFormatter(value: unknown) {
  return formatChartBarLabel(Number(value))
}
import {
  zaakAnalyticsComputeMetrics,
  type ZaakAnalyticsPeriodMetrics,
  zaakAnalyticsDowTotals,
  zaakAnalyticsFilterOrders,
  zaakAnalyticsHourTotals,
  zaakAnalyticsPctChange,
  zaakAnalyticsSeriesGross,
  zaakAnalyticsTopFromSalesRows,
  zaakAnalyticsTopOrderProfiles,
  type ZaakAnalyticsTopRow,
} from '@/lib/zaak-analytics/metrics'

const chartAxis = {
  tick: { fontSize: 11, fill: ZAAK_ANALYTICS_CHART.tick },
  axisLine: false,
  tickLine: false,
} as const

const chartTooltipStyle = {
  borderRadius: 8,
  border: '1px solid #e5e7eb',
  fontSize: 13,
}
type ViewTab = 'standard' | 'prev_month_yoy' | 'more'

export function ZaakAnalyticsClient({ tenant }: { tenant: string }) {
  const { t } = useLanguage()
  const [tab, setTab] = useState<ViewTab>('standard')
  const [preset, setPreset] = useState<ZaakAnalyticsDatePreset>('last_7_days')
  const [range, setRange] = useState<ZaakAnalyticsYmdRange>(() =>
    zaakAnalyticsResolvePreset('last_7_days'),
  )
  const [compareMode, setCompareMode] = useState<ZaakAnalyticsCompareMode | null>(
    'same_days_prev_year',
  )
  const [interval, setInterval] = useState<ZaakAnalyticsInterval>('day')
  const [weekdays, setWeekdays] = useState<number[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [popDate, setPopDate] = useState(false)
  const [popCompare, setPopCompare] = useState(false)
  const [popInterval, setPopInterval] = useState(false)
  const [popWeekday, setPopWeekday] = useState(false)
  const [revenueGroups, setRevenueGroups] = useState<ZaakAnalyticsTopRow[]>([])
  const [revenueGroupsLoading, setRevenueGroupsLoading] = useState(false)
  const [serverBundle, setServerBundle] = useState<ZaakAnalyticsServerBundle | null>(null)

  const compareRange = useMemo(() => {
    if (!compareMode) return null
    return zaakAnalyticsComparisonRange(range, compareMode)
  }, [range, compareMode])

  useEffect(() => {
    if (tab === 'prev_month_yoy') {
      const r = zaakAnalyticsResolvePreset('last_month')
      setPreset('last_month')
      setRange(r)
      setCompareMode('same_dates_prev_year')
    }
  }, [tab])

  const weekdayFilter = weekdays.length > 0 && weekdays.length < 7 ? weekdays : null
  const weekdaySingle =
    weekdayFilter && weekdayFilter.length === 1 ? weekdayFilter[0]! : null

  const useServerAgg = useMemo(
    () => zaakAnalyticsPreferServerAggregate(range, compareRange),
    [range, compareRange],
  )

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setServerBundle(null)
    setOrders([])
    void (async () => {
      try {
        if (useServerAgg) {
          const bundle = await fetchZaakAnalyticsBundle(
            tenant,
            range.startYmd,
            range.endYmd,
            interval,
            compareRange?.startYmd ?? null,
            compareRange?.endYmd ?? null,
            weekdayFilter,
          )
          if (!cancelled) setServerBundle(bundle)
        } else {
          const primaryUtc = zaakAnalyticsRangeToUtc(range)
          const compareUtc = compareRange ? zaakAnalyticsRangeToUtc(compareRange) : null
          const fetchUtc = compareUtc
            ? zaakAnalyticsUnionUtc(primaryUtc, compareUtc)
            : primaryUtc
          const rows = (await fetchTenantOrdersForOmzetOverview(
            tenant,
            fetchUtc.startUTC,
            fetchUtc.endUTC,
          )) as unknown as Order[]
          if (!cancelled) setOrders(rows)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [tenant, range, compareRange, interval, useServerAgg, weekdayFilter])

  useEffect(() => {
    if (loading) return
    let cancelled = false
    setRevenueGroupsLoading(true)
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const rows = await fetchZaakAnalyticsRevenueGroups(
            tenant,
            range.startYmd,
            range.endYmd,
            weekdaySingle,
          )
          if (!cancelled) {
            setRevenueGroups(zaakAnalyticsTopFromSalesRows(rows))
          }
        } finally {
          if (!cancelled) setRevenueGroupsLoading(false)
        }
      })()
    }, 80)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [tenant, range.startYmd, range.endYmd, weekdaySingle, loading])

  const currentOrders = useMemo(
    () => zaakAnalyticsFilterOrders(orders, range, weekdayFilter),
    [orders, range, weekdayFilter],
  )
  const previousOrders = useMemo(() => {
    if (!compareRange) return [] as Order[]
    return zaakAnalyticsFilterOrders(orders, compareRange, weekdayFilter)
  }, [orders, compareRange, weekdayFilter])

  const cur = useMemo(
    () => serverBundle?.metrics ?? zaakAnalyticsComputeMetrics(currentOrders),
    [serverBundle, currentOrders],
  )
  const prev = useMemo(
    () =>
      serverBundle?.compareMetrics ??
      (compareRange ? zaakAnalyticsComputeMetrics(previousOrders) : zaakAnalyticsComputeMetrics([])),
    [serverBundle, compareRange, previousOrders],
  )
  const orderProfiles = useMemo(
    () => serverBundle?.orderProfiles ?? zaakAnalyticsTopOrderProfiles(currentOrders),
    [serverBundle, currentOrders],
  )

  const series = useMemo(() => {
    if (serverBundle) return serverBundle.series
    if (!compareRange) {
      return zaakAnalyticsSeriesGross(currentOrders, [], interval, range, range)
    }
    return zaakAnalyticsSeriesGross(currentOrders, previousOrders, interval, range, compareRange)
  }, [serverBundle, currentOrders, previousOrders, interval, range, compareRange])

  const dow = useMemo(
    () => serverBundle?.dow ?? zaakAnalyticsDowTotals(currentOrders),
    [serverBundle, currentOrders],
  )
  const hours = useMemo(
    () => serverBundle?.hours ?? zaakAnalyticsHourTotals(currentOrders),
    [serverBundle, currentOrders],
  )

  const updatedLabel = useMemo(() => {
    const now = new Date()
    return now.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Brussels' })
  }, [loading])

  const applyRange = (p: ZaakAnalyticsDatePreset, r: ZaakAnalyticsYmdRange) => {
    setPopDate(false)
    setLoading(true)
    setServerBundle(null)
    setOrders([])
    startTransition(() => {
      setPreset(p)
      setRange(r)
    })
  }

  const kpi = (label: string, value: string, delta: number | null) => (
    <div className="min-w-[140px] flex-1 border-r border-[#e5e7eb] px-4 py-3 last:border-r-0">
      <p className="text-xs font-medium text-[#6b7280]">{label}</p>
      <p className="mt-1 text-xl font-semibold text-[#111827]">{value}</p>
      {compareMode && delta !== null ? (
        <p className={`mt-0.5 text-sm ${delta >= 0 ? 'text-[#059669]' : 'text-[#dc2626]'}`}>
          {formatSalesReportPct(delta)}{' '}
          <span className="text-[#6b7280]">{t('zaakAnalytics.vsCompare')}</span>
        </p>
      ) : null}
    </div>
  )

  return (
    <div className="min-h-full bg-[#f3f4f6] px-2 py-5 sm:px-4">
      <div className="mx-auto max-w-[min(100%,1400px)]">
        <h1 className="text-2xl font-semibold tracking-tight text-[#111827]">
          {t('adminHamburger.items.sm_rpt_zaak_analytics')}
        </h1>
        <div className="mt-4 flex flex-wrap items-center gap-6 border-b border-[#e5e7eb] pb-2 text-sm font-medium">
          <button
            type="button"
            onClick={() => setTab('standard')}
            className={tab === 'standard' ? 'border-b-2 border-[#111827] pb-2 text-[#111827]' : 'text-[#6b7280]'}
          >
            {t('zaakAnalytics.tabs.standard')}
          </button>
          <button
            type="button"
            onClick={() => setTab('prev_month_yoy')}
            className={
              tab === 'prev_month_yoy' ? 'border-b-2 border-[#111827] pb-2 text-[#111827]' : 'text-[#6b7280]'
            }
          >
            {t('zaakAnalytics.tabs.prevMonthYoy')}
          </button>
          <span className="text-[#6b7280]">{t('zaakAnalytics.tabs.more')} ▾</span>
        </div>

        <div className="relative mt-4 flex flex-wrap items-center gap-2">
          <div className="relative">
            <ZaakAnalyticsFilterPill onClick={() => setPopDate(true)}>
              {preset === 'custom'
                ? zaakAnalyticsFormatRangeShort(range)
                : t(`zaakAnalytics.presets.${preset}`)}
            </ZaakAnalyticsFilterPill>
            <ZaakAnalyticsDateRangePopover
              open={popDate}
              onClose={() => setPopDate(false)}
              preset={preset}
              range={range}
              onApply={applyRange}
            />
          </div>

          <div className="relative">
            {compareMode ? (
              <button
                type="button"
                onClick={() => setPopCompare(true)}
                className="inline-flex items-center gap-1 rounded-full border border-[#c7d2fe] bg-[#eef2ff] px-3 py-1.5 text-sm text-[#4338ca]"
              >
                {t(`zaakAnalytics.compare.${compareMode}`)}
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation()
                    setCompareMode(null)
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && setCompareMode(null)}
                  className="ml-1"
                  aria-label="clear"
                >
                  ×
                </span>
                <span className="text-[#6b7280]" aria-hidden>
                  ▾
                </span>
              </button>
            ) : (
              <ZaakAnalyticsFilterPill onClick={() => setPopCompare(true)} active>
                {t('zaakAnalytics.compare.pick')}
              </ZaakAnalyticsFilterPill>
            )}
            <ZaakAnalyticsComparePopover
              open={popCompare}
              onClose={() => setPopCompare(false)}
              mode={compareMode}
              onApply={setCompareMode}
            />
          </div>

          <div className="relative">
            <ZaakAnalyticsFilterPill onClick={() => setPopInterval(true)}>
              {t(`zaakAnalytics.interval.${interval}`)}
            </ZaakAnalyticsFilterPill>
            <ZaakAnalyticsIntervalPopover
              open={popInterval}
              onClose={() => setPopInterval(false)}
              interval={interval}
              onApply={setInterval}
            />
          </div>

          <ZaakAnalyticsFilterPill onClick={() => {}}>
            {t('zaakAnalytics.locations.all')}
          </ZaakAnalyticsFilterPill>

          <div className="relative">
            <ZaakAnalyticsFilterPill onClick={() => setPopWeekday(true)}>
              {t('zaakAnalytics.weekday.label')}
            </ZaakAnalyticsFilterPill>
            <ZaakAnalyticsWeekdayPopover
              open={popWeekday}
              onClose={() => setPopWeekday(false)}
              selected={weekdays}
              onApply={setWeekdays}
            />
          </div>
        </div>

        <p className="mt-3 text-sm text-[#6b7280]">{t('zaakAnalytics.locations.caption')}</p>

        <div className="mt-4 flex flex-wrap overflow-hidden rounded-lg border border-[#e5e7eb] bg-white">
          {kpi(
            t('zaakAnalytics.kpi.gross'),
            formatSalesReportEuro(cur.grossSales),
            compareMode ? zaakAnalyticsPctChange(cur.grossSales, prev.grossSales) : null,
          )}
          {kpi(
            t('zaakAnalytics.kpi.orders'),
            String(cur.orderCount),
            compareMode ? zaakAnalyticsPctChange(cur.orderCount, prev.orderCount) : null,
          )}
          {kpi(
            t('zaakAnalytics.kpi.avgOrder'),
            formatSalesReportEuro(cur.avgOrder),
            compareMode ? zaakAnalyticsPctChange(cur.avgOrder, prev.avgOrder) : null,
          )}
          {kpi(
            t('zaakAnalytics.kpi.covers'),
            String(cur.covers),
            compareMode ? zaakAnalyticsPctChange(cur.covers, prev.covers) : null,
          )}
          {kpi(
            t('zaakAnalytics.kpi.avgCover'),
            formatSalesReportEuro(cur.avgCover),
            compareMode ? zaakAnalyticsPctChange(cur.avgCover, prev.avgCover) : null,
          )}
          {kpi(
            t('zaakAnalytics.kpi.ordersNoCovers'),
            String(cur.ordersWithoutCovers),
            compareMode
              ? zaakAnalyticsPctChange(cur.ordersWithoutCovers, prev.ordersWithoutCovers)
              : null,
          )}
        </div>

        <div className="mt-6 rounded-xl border border-[#e5e7eb] bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-[#111827]">{t('zaakAnalytics.charts.grossTitle')}</h2>
              <p className="text-sm text-[#6b7280]">
                {t('zaakAnalytics.charts.updated').replace('{time}', updatedLabel)}
              </p>
            </div>
            <span className="rounded-full border border-[#e5e7eb] bg-white px-3 py-1.5 text-sm text-[#374151] shadow-sm">
              {t('zaakAnalytics.charts.grossTitle')} ▾
            </span>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#374151]">
            {compareMode && compareRange ? (
              <>
                <span className="inline-flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                    style={{ backgroundColor: ZAAK_ANALYTICS_CHART.barCurrent }}
                  />
                  <span>
                    {zaakAnalyticsFormatRangeShort(range)} ·{' '}
                    <span className="font-medium text-[#111827]">
                      {formatSalesReportEuro(cur.grossSales)}
                    </span>
                  </span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                    style={{ backgroundColor: ZAAK_ANALYTICS_CHART.barCompare }}
                  />
                  <span>
                    {zaakAnalyticsFormatRangeShort(compareRange)} ·{' '}
                    <span className="font-medium text-[#111827]">
                      {formatSalesReportEuro(prev.grossSales)}
                    </span>
                  </span>
                </span>
              </>
            ) : (
              <span className="inline-flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                  style={{ backgroundColor: ZAAK_ANALYTICS_CHART.barCurrent }}
                />
                <span>
                  {zaakAnalyticsFormatRangeShort(range)} ·{' '}
                  <span className="font-medium text-[#111827]">
                    {formatSalesReportEuro(cur.grossSales)}
                  </span>
                </span>
              </span>
            )}
          </div>
          <div className="mt-4 h-[320px] w-full">
            {loading ? (
              <div className="flex h-full items-center justify-center text-sm text-[#6b7280]">
                {useServerAgg ? t('zaakAnalytics.loadingLong') : t('zaakAnalytics.loading')}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={series}
                  margin={{ top: 32, right: 12, left: 4, bottom: 4 }}
                  barCategoryGap={compareMode ? '18%' : '28%'}
                  barGap={2}
                >
                  <CartesianGrid
                    vertical={false}
                    stroke={ZAAK_ANALYTICS_CHART.grid}
                    strokeDasharray="0"
                  />
                  <XAxis dataKey="label" interval={0} angle={series.length > 12 ? -35 : 0} textAnchor={series.length > 12 ? 'end' : 'middle'} height={series.length > 12 ? 56 : 28} {...chartAxis} />
                  <YAxis
                    width={72}
                    tickFormatter={formatChartAxisEuro}
                    {...chartAxis}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(76, 142, 245, 0.06)' }}
                    contentStyle={chartTooltipStyle}
                    formatter={(v) => formatSalesReportEuro(Number(v ?? 0))}
                  />
                  {compareMode ? (
                    <>
                      <Bar
                        dataKey="previous"
                        fill={ZAAK_ANALYTICS_CHART.barCompare}
                        maxBarSize={10}
                        name={t('zaakAnalytics.charts.compare')}
                      >
                        <LabelList
                          dataKey="previous"
                          formatter={chartBarLabelFormatter}
                          {...barValueLabel}
                        />
                      </Bar>
                      <Bar
                        dataKey="current"
                        fill={ZAAK_ANALYTICS_CHART.barCurrent}
                        maxBarSize={10}
                        name={t('zaakAnalytics.charts.current')}
                      >
                        <LabelList
                          dataKey="current"
                          formatter={chartBarLabelFormatter}
                          {...barValueLabel}
                        />
                      </Bar>
                    </>
                  ) : (
                    <Bar
                      dataKey="current"
                      fill={ZAAK_ANALYTICS_CHART.barCurrent}
                      maxBarSize={14}
                      radius={[2, 2, 0, 0]}
                      name={t('zaakAnalytics.charts.current')}
                    >
                      <LabelList
                        dataKey="current"
                        formatter={chartBarLabelFormatter}
                        {...barValueLabel}
                      />
                    </Bar>
                  )}
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="mt-8 grid gap-8 border-t border-[#f3f4f6] pt-8 lg:grid-cols-2">
            <MiniBarChart
              title={t('zaakAnalytics.charts.byWeekday')}
              labels={['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo']}
              values={dow}
              maxBarSize={32}
              showBarLabels
            />
            <MiniBarChart
              title={t('zaakAnalytics.charts.byHour')}
              labels={Array.from({ length: 24 }, (_, i) => (i % 2 === 1 ? String(i).padStart(2, '0') : ''))}
              values={hours}
              maxBarSize={6}
            />
          </div>
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <MetricsTable
            title={t('zaakAnalytics.sections.salesOverview')}
            range={range}
            compareRange={compareRange}
            rows={[
              ['gross', cur.grossSales, prev.grossSales],
              ['compensations', cur.compensations, prev.compensations],
              ['discounts', cur.discounts, prev.discounts],
              ['sales', cur.sales, prev.sales],
              ['taxes', cur.taxes, prev.taxes],
              ['net', cur.netSales, prev.netSales],
            ]}
            t={t}
            compare={!!compareMode}
          />
          <MetricsTable
            title={t('zaakAnalytics.sections.service')}
            range={range}
            compareRange={compareRange}
            rows={[['total', cur.serviceCharges, prev.serviceCharges]]}
            t={t}
            compare={!!compareMode}
          />
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <PaymentsSection cur={cur} prev={prev} range={range} compareRange={compareRange} compare={!!compareMode} t={t} />
          <EmptySection title={t('zaakAnalytics.sections.refunds')} />
          <EmptySection title={t('zaakAnalytics.sections.losses')} />
          <EmptySection title={t('zaakAnalytics.sections.discounts')} />
          <EmptySection title={t('zaakAnalytics.sections.cancellations')} />
          <EmptySection title={t('zaakAnalytics.sections.tips')} />
          <TopFiveSection
            title={t('zaakAnalytics.sections.revenueGroups')}
            rows={revenueGroups}
            loading={revenueGroupsLoading}
          />
          <TopFiveSection
            title={t('zaakAnalytics.sections.orderProfiles')}
            rows={orderProfiles}
            labelKey={(key) =>
              key.startsWith('custom:')
                ? key.slice(7)
                : t(`zaakAnalytics.orderTypes.${key}`)
            }
          />
          <UnpaidSection range={range} compareRange={compareRange} t={t} compare={!!compareMode} />
          <EmptySection title={t('zaakAnalytics.sections.taxes')} />
        </div>
      </div>
    </div>
  )
}

function MiniBarChart({
  title,
  labels,
  values,
  maxBarSize = 24,
  showBarLabels = false,
}: {
  title: string
  labels: string[]
  values: number[]
  maxBarSize?: number
  showBarLabels?: boolean
}) {
  const data = values.map((v, i) => ({ label: labels[i] ?? String(i).padStart(2, '0'), v }))
  const max = Math.max(...values, 1)
  return (
    <div>
      <h3 className="text-base font-semibold text-[#111827]">{title}</h3>
      <div className="mt-3 h-[200px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: showBarLabels ? 28 : 8, right: 8, left: 0, bottom: 4 }}
          >
            <CartesianGrid vertical={false} stroke={ZAAK_ANALYTICS_CHART.grid} strokeDasharray="0" />
            <XAxis dataKey="label" interval={0} {...chartAxis} />
            <YAxis
              width={64}
              tickFormatter={formatChartAxisEuro}
              domain={[0, max * 1.08]}
              {...chartAxis}
            />
            <Tooltip
              cursor={{ fill: 'rgba(107, 163, 245, 0.08)' }}
              contentStyle={chartTooltipStyle}
              formatter={(v) => formatSalesReportEuro(Number(v ?? 0))}
            />
            <Bar
              dataKey="v"
              fill={ZAAK_ANALYTICS_CHART.barMini}
              maxBarSize={maxBarSize}
              radius={[2, 2, 0, 0]}
            >
              {showBarLabels ? (
                <LabelList
                  dataKey="v"
                  formatter={chartBarLabelFormatter}
                  fontSize={10}
                  fill="#374151"
                  fontWeight={600}
                  position="top"
                />
              ) : null}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

function MetricsTable({
  title,
  range,
  compareRange,
  rows,
  t,
  compare,
}: {
  title: string
  range: ZaakAnalyticsYmdRange
  compareRange: ZaakAnalyticsYmdRange | null
  rows: [string, number, number][]
  t: (k: string) => string
  compare: boolean
}) {
  return (
    <div className="rounded-lg border border-[#e5e7eb] bg-white p-5">
      <h3 className="text-base font-semibold text-[#111827]">{title}</h3>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[#6b7280]">
              <th className="pb-2 font-medium" />
              <th className="pb-2 font-medium">{zaakAnalyticsFormatRangeShort(range)}</th>
              {compare && compareRange ? (
                <th className="pb-2 font-medium">{zaakAnalyticsFormatRangeShort(compareRange)}</th>
              ) : null}
              {compare ? <th className="pb-2 font-medium">%</th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map(([key, c, p]) => {
              const pct = zaakAnalyticsPctChange(c, p)
              return (
                <tr key={key} className="border-t border-[#f3f4f6]">
                  <td className="py-2 text-[#111827]">{t(`zaakAnalytics.metrics.${key}`)}</td>
                  <td className="py-2">{formatSalesReportEuro(c)}</td>
                  {compare && compareRange ? (
                    <td className="py-2">{formatSalesReportEuro(p)}</td>
                  ) : null}
                  {compare ? (
                    <td className={`py-2 ${pct !== null && pct < 0 ? 'text-[#dc2626]' : 'text-[#059669]'}`}>
                      {pct === null ? '—' : formatSalesReportPct(pct)}
                    </td>
                  ) : null}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function TopFiveSection({
  title,
  rows,
  loading = false,
  labelKey,
}: {
  title: string
  rows: ZaakAnalyticsTopRow[]
  loading?: boolean
  labelKey?: (key: string) => string
}) {
  const { t } = useLanguage()
  const resolve = labelKey ?? ((k: string) => k)
  const total = rows.reduce((s, r) => s + r.amount, 0)
  return (
    <div className="rounded-lg border border-[#e5e7eb] bg-white p-5">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-base font-semibold text-[#111827]">{title}</h3>
          <p className="text-sm text-[#6b7280]">{t('zaakAnalytics.top5')}</p>
        </div>
        <span className="text-[#6366f1]">›</span>
      </div>
      {loading ? (
        <p className="mt-6 text-sm text-[#6b7280]">{t('zaakAnalytics.loading')}</p>
      ) : rows.length === 0 ? (
        <>
          <p className="mt-6 text-sm font-medium text-[#111827]">{t('zaakAnalytics.empty.title')}</p>
          <p className="mt-1 text-sm text-[#6b7280]">{t('zaakAnalytics.empty.hint')}</p>
        </>
      ) : (
        <ul className="mt-4 divide-y divide-[#f3f4f6]">
          {rows.map((row) => {
            const pct = total > 0 ? Math.round((row.amount / total) * 1000) / 10 : 0
            return (
              <li key={row.key} className="flex items-center justify-between gap-3 py-3 text-sm">
                <span className="min-w-0 truncate font-medium text-[#111827]">
                  {labelKey ? resolve(row.key) : row.label}
                </span>
                <span className="shrink-0 text-[#6b7280]">{pct}%</span>
                <span className="shrink-0 font-medium text-[#111827]">
                  {formatSalesReportEuro(row.amount)}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function EmptySection({ title, subtitle }: { title: string; subtitle?: string }) {
  const { t } = useLanguage()
  return (
    <div className="rounded-lg border border-[#e5e7eb] bg-white p-5">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-base font-semibold text-[#111827]">{title}</h3>
          {subtitle ? <p className="text-sm text-[#6b7280]">{subtitle}</p> : null}
        </div>
        <span className="text-[#6366f1]">›</span>
      </div>
      <p className="mt-6 text-sm font-medium text-[#111827]">{t('zaakAnalytics.empty.title')}</p>
      <p className="mt-1 text-sm text-[#6b7280]">{t('zaakAnalytics.empty.hint')}</p>
    </div>
  )
}

function PaymentsSection({
  cur,
  prev,
  range,
  compareRange,
  compare,
  t,
}: {
  cur: ZaakAnalyticsPeriodMetrics
  prev: ZaakAnalyticsPeriodMetrics
  range: ZaakAnalyticsYmdRange
  compareRange: ZaakAnalyticsYmdRange | null
  compare: boolean
  t: (k: string) => string
}) {
  const total = cur.paymentsCash + cur.paymentsCard + cur.paymentsOnline
  if (total <= 0) {
    return <EmptySection title={t('zaakAnalytics.sections.payments')} />
  }
  return (
    <MetricsTable
      title={t('zaakAnalytics.sections.payments')}
      range={range}
      compareRange={compareRange}
      rows={[
        ['cash', cur.paymentsCash, prev.paymentsCash],
        ['card', cur.paymentsCard, prev.paymentsCard],
        ['online', cur.paymentsOnline, prev.paymentsOnline],
      ]}
      t={t}
      compare={compare}
    />
  )
}

function UnpaidSection({
  range,
  compareRange,
  t,
  compare,
}: {
  range: ZaakAnalyticsYmdRange
  compareRange: ZaakAnalyticsYmdRange | null
  t: (k: string, vars?: Record<string, string>) => string
  compare: boolean
}) {
  return (
    <div className="rounded-lg border border-[#e5e7eb] bg-white p-5">
      <h3 className="text-base font-semibold text-[#111827]">{t('zaakAnalytics.sections.unpaid')}</h3>
      <table className="mt-4 w-full text-sm">
        <thead>
          <tr className="text-left text-[#6b7280]">
            <th />
            <th>{zaakAnalyticsFormatRangeShort(range)}</th>
            {compare && compareRange ? <th>{zaakAnalyticsFormatRangeShort(compareRange)}</th> : null}
          </tr>
        </thead>
        <tbody>
          {['startAmount', 'startOrders', 'endAmount', 'endOrders', 'deltaAmount', 'deltaOrders'].map((row) => (
            <tr key={row} className="border-t border-[#f3f4f6]">
              <td className="py-2">{t(`zaakAnalytics.unpaid.${row}`)}</td>
              <td className="py-2">{row.includes('Orders') ? '0' : formatSalesReportEuro(0)}</td>
              {compare && compareRange ? (
                <td className="py-2">{row.includes('end') || row.includes('delta') ? '—' : row.includes('Orders') ? '0' : formatSalesReportEuro(0)}</td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}