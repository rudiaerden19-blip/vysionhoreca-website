const NL_MON = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']

export const ZAAK_ANALYTICS_CHART = {
  barCurrent: '#4C8EF5',
  barCompare: '#A8CCF8',
  barMini: '#6BA3F5',
  grid: '#E8EAED',
  tick: '#6B7280',
} as const

export function formatChartAxisEuro(value: number): string {
  const n = Number.isFinite(value) ? Math.round(value) : 0
  const abs = Math.abs(n)
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `€ ${n < 0 ? '-' : ''}${formatted}`
}

/** Label boven staaf — volledige euro met centen. */
export function formatChartBarLabel(value: number): string {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return ''
  const fixed = n.toFixed(2)
  const [intPart, dec] = fixed.split('.')
  const withDots = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `€ ${withDots},${dec}`
}

export function zaakAnalyticsWeekBucketLabel(startYmd: string, endYmd: string): string {
  const sd = Number(startYmd.slice(8, 10))
  const ed = Number(endYmd.slice(8, 10))
  const sm = NL_MON[Number(startYmd.slice(5, 7)) - 1]
  const em = NL_MON[Number(endYmd.slice(5, 7)) - 1]
  if (startYmd.slice(0, 7) === endYmd.slice(0, 7)) return `${sd}–${ed} ${sm}`
  return `${sd} ${sm}–${ed} ${em}`
}

export function zaakAnalyticsMonthBucketLabel(ym: string): string {
  const m = Number(ym.slice(5, 7))
  return NL_MON[m - 1] ?? ym
}