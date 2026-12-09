import type { Locale } from './config'
import { defaultLocale } from './config'
import nlMessages from '../../messages/nl.json'

export type Messages = Record<string, unknown>

const nl = nlMessages as Messages

export function getDefaultLocaleMessages(): Messages {
  return nl
}

export function translateKey(
  key: string,
  _locale: Locale,
  catalog: Partial<Record<Locale, Messages>>,
): string {
  const keys = key.split('.')
  const primary = catalog[defaultLocale] ?? nl

  let value: unknown = primary
  for (const k of keys) {
    if (value && typeof value === 'object' && k in (value as object)) {
      value = (value as Record<string, unknown>)[k]
    } else {
      return key
    }
  }

  return typeof value === 'string' ? value : key
}