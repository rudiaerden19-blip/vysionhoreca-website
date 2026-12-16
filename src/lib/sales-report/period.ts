import {
  addDaysToBelgiumYMD,
  getBelgiumDateString,
  getBelgiumWeekdayMon0,
} from '@/lib/belgium-date-bounds'
import type { SalesReportPeriodPreset } from '@/lib/sales-report/types'

export type SalesReportPeriodMode = 'today' | 'week' | 'month'

export function startOfBelgiumWeekYmd(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number)
  const dow = getBelgiumWeekdayMon0(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)))
  return addDaysToBelgiumYMD(ymd, -dow)
}

export function salesReportPeriodBounds(
  mode: SalesReportPeriodMode,
  anchorYmd: string,
): { from: string; to: string } {
  if (mode === 'today') return { from: anchorYmd, to: anchorYmd }
  if (mode === 'week') return { from: startOfBelgiumWeekYmd(anchorYmd), to: anchorYmd }
  return { from: `${anchorYmd.slice(0, 7)}-01`, to: anchorYmd }
}

export function formatSalesReportBelgiumDate(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Intl.DateTimeFormat('nl-BE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Brussels',
  }).format(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)))
}

export function periodRangeForPreset(
  preset: SalesReportPeriodPreset,
  today = getBelgiumDateString(),
): { from: string; to: string; label: string } {
  const year = today.slice(0, 4)
  switch (preset) {
    case 'ytd':
      return { from: `${year}-01-01`, to: today, label: 'Jaar tot huidige datum' }
    case 'weekends_this_year':
      return { from: `${year}-01-01`, to: today, label: 'Weekends dit jaar' }
    case 'weekends_vs_last_year':
      return { from: `${year}-01-01`, to: today, label: 'Weekends t.o.v. vorig jaar' }
    case 'vs_last_year': {
      const prev = String(Number(year) - 1)
      return { from: `${prev}-01-01`, to: `${prev}-12-31`, label: 'T.o.v. vorig jaar' }
    }
    default:
      return { from: addDaysToBelgiumYMD(today, -30), to: today, label: 'Aangepaste periode' }
  }
}