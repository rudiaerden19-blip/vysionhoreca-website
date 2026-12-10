/** Afhaal-/bezorgmoment tonen (scheduled_date + scheduled_time), tenant-onafhankelijk. */

export const ORDER_SCHEDULE_TIME_ZONE = 'Europe/Brussels'

function intlLocaleTag(locale: string): string {
  return locale === 'nl'
    ? 'nl-BE'
    : locale === 'fr'
      ? 'fr-BE'
      : locale === 'de'
        ? 'de-BE'
        : locale === 'es'
          ? 'es-ES'
          : locale === 'it'
            ? 'it-IT'
            : locale === 'ja'
              ? 'ja-JP'
              : locale === 'zh'
                ? 'zh-CN'
                : locale === 'ar'
                  ? 'ar-SA'
                  : 'en-BE'
}

export function isValidScheduledTimeHm(value: string): boolean {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(value || '').trim())
}

/** HH:mm in Europe/Brussels uit ISO-timestamp (besteltijd). */
export function formatOrderClockHm(
  iso: string | null | undefined,
  locale: string,
  timeZone = ORDER_SCHEDULE_TIME_ZONE,
): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat(intlLocaleTag(locale), {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  }).format(d)
}

/** DD/MM/JJJJ om HH:mm — plaatsingstijd bestelling (admin + bon). */
export function formatOrderPlacedDateTime(
  iso: string | undefined,
  locale: string,
  timeZone = ORDER_SCHEDULE_TIME_ZONE,
): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const tag = intlLocaleTag(locale)
  const datePart = new Intl.DateTimeFormat(tag, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone,
  }).format(d)
  const hm = formatOrderClockHm(iso, locale, timeZone)
  const connector = locale === 'nl' ? 'om' : 'at'
  return hm ? `${datePart} ${connector} ${hm}` : datePart
}

export function formatOrderScheduleDetail(
  order: { scheduled_date?: string | null; scheduled_time?: string | null },
  locale: string,
): string | null {
  const loc = intlLocaleTag(locale)

  const dateStr = order.scheduled_date
    ? new Date(order.scheduled_date).toLocaleDateString(loc, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : ''

  const timeStr = (order.scheduled_time || '').trim()
  if (!dateStr && !timeStr) return null

  if (dateStr && timeStr) {
    const connector =
      locale === 'nl'
        ? 'om'
        : locale === 'de'
          ? 'um'
          : locale === 'fr'
            ? 'à'
            : locale === 'it'
              ? 'alle'
              : locale === 'es'
                ? 'a las'
                : locale === 'ar'
                  ? 'في'
                  : 'at'
    if (locale === 'ja' || locale === 'zh') {
      return `${dateStr} · ${timeStr}`
    }
    return `${dateStr} ${connector} ${timeStr}`
  }
  return dateStr || timeStr
}

/**
 * Gewenst afhaal-/bezorgmoment mét uur: `scheduled_time`, anders plaatsingstijd (created_at).
 * Gebruik overal waar zaak + klant een uur moeten zien.
 */
export function formatOrderScheduleDetailWithTime(
  order: {
    scheduled_date?: string | null
    scheduled_time?: string | null
    created_at?: string | null
  },
  locale: string,
): string | null {
  const schedTime = (order.scheduled_time || '').trim()
  const placedHm = formatOrderClockHm(order.created_at, locale)
  const timeForSchedule = schedTime || placedHm

  if (order.scheduled_date) {
    const dateOnly = formatOrderScheduleDetail(
      { scheduled_date: order.scheduled_date, scheduled_time: null },
      locale,
    )
    if (dateOnly && timeForSchedule) {
      const connector = locale === 'nl' ? 'om' : 'at'
      return `${dateOnly} ${connector} ${timeForSchedule}`
    }
    return dateOnly || timeForSchedule || null
  }

  if (schedTime) return schedTime
  if (placedHm) return placedHm
  return null
}

/** Thermische bon: regel na «GEWENST:». */
export function formatOrderRequestedDateTimeForReceipt(
  order: {
    scheduled_date?: string | null
    scheduled_time?: string | null
    created_at?: string | null
  },
  locale: string,
): string {
  const detail = formatOrderScheduleDetailWithTime(order, locale)
  if (detail) return detail
  return formatOrderPlacedDateTime(order.created_at ?? undefined, locale)
}