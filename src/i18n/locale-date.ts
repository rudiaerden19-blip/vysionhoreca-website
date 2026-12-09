import type { Locale } from './config'

/** BCP 47 voor datums in de app (België/Nederland). */
export const localeDateTags: Record<Locale, string> = {
  nl: 'nl-BE',
}

export function localeToDateTag(_locale: Locale): string {
  return localeDateTags.nl
}