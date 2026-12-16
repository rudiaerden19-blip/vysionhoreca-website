import { addDaysToBelgiumYMD, getBelgiumDateString } from '@/lib/belgium-date-bounds'
import type { SalesReportPeriodPreset } from '@/lib/sales-report/types'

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