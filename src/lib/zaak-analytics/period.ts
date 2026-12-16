import {
  addDaysToBelgiumYMD,
  getBelgiumDateString,
  getBelgiumWeekdayMon0,
  getDateBoundsForBelgium,
} from '@/lib/belgium-date-bounds'
import { getTenantBusinessDayBounds, type TenantHourRow } from '@/lib/tenant-business-day'

export type ZaakAnalyticsDatePreset =
  | 'custom'
  | 'last_7_days'
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'last_week'
  | 'this_month'
  | 'last_month'
  | 'ytd'

export type ZaakAnalyticsCompareMode =
  | 'same_days_prev_week'
  | 'same_days_prev_month'
  | 'same_dates_prev_month'
  | 'same_days_prev_year'
  | 'same_dates_prev_year'

export type ZaakAnalyticsInterval = 'hour' | 'day' | 'week' | 'month'

export type ZaakAnalyticsYmdRange = { startYmd: string; endYmd: string }

export function zaakAnalyticsDaysInclusive(range: ZaakAnalyticsYmdRange): number {
  let n = 0
  let d = range.startYmd
  while (d <= range.endYmd) {
    n += 1
    if (d === range.endYmd) break
    d = addDaysToBelgiumYMD(d, 1)
  }
  return n
}

function monthStartYmd(year: number, month1: number): string {
  return `${year}-${String(month1).padStart(2, '0')}-01`
}

function monthEndYmd(year: number, month1: number): string {
  const last = new Date(Date.UTC(year, month1, 0)).getUTCDate()
  return `${year}-${String(month1).padStart(2, '0')}-${String(last).padStart(2, '0')}`
}

/** Zelfde kalenderdag vorig jaar (feb 29 → feb 28). */
export function zaakAnalyticsSameDatesPrevYear(range: ZaakAnalyticsYmdRange): ZaakAnalyticsYmdRange {
  const shiftOne = (ymd: string) => {
    const [y, m, d] = ymd.split('-').map(Number)
    const targetY = y - 1
    const end = monthEndYmd(targetY, m)
    const maxDay = Number(end.slice(8, 10))
    const day = Math.min(d, maxDay)
    return `${targetY}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  }
  return { startYmd: shiftOne(range.startYmd), endYmd: shiftOne(range.endYmd) }
}

export function zaakAnalyticsComparisonRange(
  primary: ZaakAnalyticsYmdRange,
  mode: ZaakAnalyticsCompareMode,
): ZaakAnalyticsYmdRange {
  switch (mode) {
    case 'same_days_prev_week':
      return {
        startYmd: addDaysToBelgiumYMD(primary.startYmd, -7),
        endYmd: addDaysToBelgiumYMD(primary.endYmd, -7),
      }
    case 'same_days_prev_month':
      return {
        startYmd: addDaysToBelgiumYMD(primary.startYmd, -28),
        endYmd: addDaysToBelgiumYMD(primary.endYmd, -28),
      }
    case 'same_dates_prev_month': {
      const [sy, sm] = primary.startYmd.split('-').map(Number)
      const [ey, em] = primary.endYmd.split('-').map(Number)
      const prevSm = sm === 1 ? 12 : sm - 1
      const prevSy = sm === 1 ? sy - 1 : sy
      const prevEm = em === 1 ? 12 : em - 1
      const prevEy = em === 1 ? ey - 1 : ey
      const startDay = Number(primary.startYmd.slice(8, 10))
      const endDay = Number(primary.endYmd.slice(8, 10))
      const startMax = Number(monthEndYmd(prevSy, prevSm).slice(8, 10))
      const endMax = Number(monthEndYmd(prevEy, prevEm).slice(8, 10))
      return {
        startYmd: `${prevSy}-${String(prevSm).padStart(2, '0')}-${String(Math.min(startDay, startMax)).padStart(2, '0')}`,
        endYmd: `${prevEy}-${String(prevEm).padStart(2, '0')}-${String(Math.min(endDay, endMax)).padStart(2, '0')}`,
      }
    }
    case 'same_days_prev_year':
      return {
        startYmd: addDaysToBelgiumYMD(primary.startYmd, -364),
        endYmd: addDaysToBelgiumYMD(primary.endYmd, -364),
      }
    case 'same_dates_prev_year':
      return zaakAnalyticsSameDatesPrevYear(primary)
    default:
      return primary
  }
}

export function zaakAnalyticsResolvePreset(
  preset: ZaakAnalyticsDatePreset,
  opts?: { businessTodayYmd?: string; now?: Date },
): ZaakAnalyticsYmdRange {
  const today =
    opts?.businessTodayYmd?.trim() ||
    getBelgiumDateString(opts?.now ?? new Date())
  const weekdayMon0ForYmd = (ymd: string) => {
    const [y, m, d] = ymd.split('-').map(Number)
    return getBelgiumWeekdayMon0(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)))
  }
  if (preset === 'today') return { startYmd: today, endYmd: today }
  if (preset === 'yesterday') {
    const y = addDaysToBelgiumYMD(today, -1)
    return { startYmd: y, endYmd: y }
  }
  if (preset === 'last_7_days') {
    return { startYmd: addDaysToBelgiumYMD(today, -6), endYmd: today }
  }
  if (preset === 'this_week') {
    const wd = weekdayMon0ForYmd(today)
    return { startYmd: addDaysToBelgiumYMD(today, -wd), endYmd: today }
  }
  if (preset === 'last_week') {
    const wd = weekdayMon0ForYmd(today)
    const thisMon = addDaysToBelgiumYMD(today, -wd)
    const lastSun = addDaysToBelgiumYMD(thisMon, -1)
    const lastMon = addDaysToBelgiumYMD(lastSun, -6)
    return { startYmd: lastMon, endYmd: lastSun }
  }
  if (preset === 'this_month') {
    const [y, m] = today.split('-').map(Number)
    return { startYmd: monthStartYmd(y, m), endYmd: today }
  }
  if (preset === 'last_month') {
    const [y, m] = today.split('-').map(Number)
    const pm = m === 1 ? 12 : m - 1
    const py = m === 1 ? y - 1 : y
    return { startYmd: monthStartYmd(py, pm), endYmd: monthEndYmd(py, pm) }
  }
  if (preset === 'ytd') {
    const y = today.slice(0, 4)
    return { startYmd: `${y}-01-01`, endYmd: today }
  }
  return { startYmd: addDaysToBelgiumYMD(today, -6), endYmd: today }
}

export function zaakAnalyticsRangeToUtc(
  range: ZaakAnalyticsYmdRange,
  hours: TenantHourRow[] = [],
): {
  startUTC: string
  endUTC: string
} {
  if (hours.length > 0) {
    return {
      startUTC: getTenantBusinessDayBounds(range.startYmd, hours).startUTC,
      endUTC: getTenantBusinessDayBounds(range.endYmd, hours).endUTC,
    }
  }
  const startUTC = getDateBoundsForBelgium(range.startYmd).startUTC
  const endUTC = getDateBoundsForBelgium(range.endYmd).endUTC
  return { startUTC, endUTC }
}

export function zaakAnalyticsOrderInYmdRange(
  createdAt: string | null | undefined,
  range: ZaakAnalyticsYmdRange,
): boolean {
  if (!createdAt) return false
  const ymd = getBelgiumDateString(new Date(createdAt))
  return ymd >= range.startYmd && ymd <= range.endYmd
}

export function zaakAnalyticsFormatRangeLabel(range: ZaakAnalyticsYmdRange): string {
  const fmt = (ymd: string) => {
    const d = Number(ymd.slice(8, 10))
    const m = Number(ymd.slice(5, 7))
    return `${d} ${NL_SHORT[m - 1]} ${ymd.slice(0, 4)}`
  }
  if (range.startYmd === range.endYmd) return fmt(range.startYmd)
  const s = fmt(range.startYmd)
  const e = fmt(range.endYmd)
  return `${s.split(' ').slice(0, 2).join(' ')}–${e.split(' ').slice(0, 2).join(' ')} ${range.endYmd.slice(0, 4)}`
}

const NL_SHORT = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']

/** Compact zoals Square: 9–15 dec 2026 */
export function zaakAnalyticsFormatRangeShort(range: ZaakAnalyticsYmdRange): string {
  const sd = Number(range.startYmd.slice(8, 10))
  const ed = Number(range.endYmd.slice(8, 10))
  const sm = Number(range.startYmd.slice(5, 7))
  const em = Number(range.endYmd.slice(5, 7))
  const y = range.endYmd.slice(0, 4)
  if (sm === em && range.startYmd.slice(0, 4) === range.endYmd.slice(0, 4)) {
    return `${sd}–${ed} ${NL_SHORT[sm - 1]} ${y}`
  }
  return zaakAnalyticsFormatRangeLabel(range)
}

export function zaakAnalyticsUnionUtc(
  a: { startUTC: string; endUTC: string },
  b: { startUTC: string; endUTC: string },
): { startUTC: string; endUTC: string } {
  return {
    startUTC: a.startUTC < b.startUTC ? a.startUTC : b.startUTC,
    endUTC: a.endUTC > b.endUTC ? a.endUTC : b.endUTC,
  }
}