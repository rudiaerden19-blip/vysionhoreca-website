import type { Locale } from '@/i18n/config'

const NL_BE = 'nl-BE'

/** BCP-47-tag voor `Intl.DateTimeFormat` (app is NL). */
export function appIntlLocaleTag(_locale: Locale): string {
  return NL_BE
}

/**
 * Tekst in de kassa-datumbalk (compact): „wo 06 mei 2026” — weekdag afgekort,
 * dag/maand/jaar nog steeds uit dezelfde `Date`.
 * Geen vaste string — `date`bepaalt weekdag en dag tegelijk.
 */
export function formatKassaNumpadHeaderDate(date: Date, locale: Locale): string {
  const tag = NL_BE
  const fmt = new Intl.DateTimeFormat(tag, {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
  const parts = fmt.formatToParts(date)
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? ''

  const capToken = (s: string) => {
    const t = s.replace(/\.$/, '').trim()
    if (!t) return t
    return t.charAt(0).toLocaleUpperCase(tag) + t.slice(1)
  }

  const weekday = capToken(pick('weekday'))
  const day = pick('day').trim()
  let month = capToken(pick('month'))
  const year = pick('year').trim()

  // In het Nederlands spreken we vaak „sept”; Intl geeft meestal „sep”.
  if (locale === 'nl' && month.toLowerCase() === 'sep') month = 'Sept'

  return `${weekday} ${day} ${month} ${year}`.replace(/\s+/g, ' ').trim()
}

/** Klantscherm wachtscherm: weekdag + DD/MM/JJJJ — altijd in lokale tijdzone van het apparaat. */
export function formatKlantschermWaitingDateLine(
  date: Date,
  locale: Locale,
  opts?: { timeZone?: string },
): string {
  const tag = NL_BE
  const tz = opts?.timeZone ? { timeZone: opts.timeZone } : {}
  const weekday = new Intl.DateTimeFormat(tag, { weekday: 'long', ...tz }).format(date)
  const rest = new Intl.DateTimeFormat(tag, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...tz,
  }).format(date)
  const cap = (s: string) => (s.length === 0 ? s : s.charAt(0).toUpperCase() + s.slice(1))
  return `${cap(weekday)} ${rest}`
}

/** 24-uurs tijd HH:mm — altijd systeem-lokale tijd (`getHours`/`getMinutes`), geen Intl-uur (nl-BE + TZ-optie gaf op sommige engines fout uur). */
export function formatKlantschermWaitingClock(date: Date, _locale: Locale, _opts?: { timeZone?: string }): string {
  void _locale
  void _opts
  const { hours, minutes } = formatKlantschermWaitingClockParts(date, _locale, _opts)
  return `${hours}:${minutes}`
}

export function formatKassaHeaderWeekdayClockParts(
  date: Date,
  locale: Locale,
): { weekday: string; datePart: string; hours: string; minutes: string; colonVisible: boolean } {
  const tag = appIntlLocaleTag(locale)
  let weekday = new Intl.DateTimeFormat(tag, { weekday: 'long' }).format(date)
  if (weekday.length > 0) {
    weekday = weekday.charAt(0).toLocaleUpperCase(tag) + weekday.slice(1).toLocaleLowerCase(tag)
  }
  const datePart = new Intl.DateTimeFormat(tag, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
  const { hours, minutes } = formatKlantschermWaitingClockParts(date, locale)
  const colonVisible = date.getSeconds() % 2 === 0
  return { weekday, datePart, hours, minutes, colonVisible }
}

/** Kassa header — weekdag + DD/MM/JJJJ + HH:mm (lokale systeemtijd), bv. „Vrijdag 30/10/2026  00:14”. */
export function formatKassaHeaderWeekdayClock(date: Date, locale: Locale): string {
  const { weekday, datePart, hours, minutes } = formatKassaHeaderWeekdayClockParts(date, locale)
  return `${weekday} ${datePart}  ${hours}:${minutes}`
}

/** Uren en minuten apart voor grote digitale klok (knipperende dubbele punt). */
export function formatKlantschermWaitingClockParts(
  date: Date,
  _locale: Locale,
  _opts?: { timeZone?: string },
): {
  hours: string
  minutes: string
} {
  void _locale
  void _opts
  const h = date.getHours()
  const m = date.getMinutes()
  return { hours: String(h).padStart(2, '0'), minutes: String(m).padStart(2, '0') }
}
