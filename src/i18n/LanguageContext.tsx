'use client'

import React, {
  createContext,
  useContext,
  useMemo,
  useCallback,
  ReactNode,
} from 'react'
import { Locale, defaultLocale } from './config'
import { type Messages, getDefaultLocaleMessages, translateKey } from './locale-messages'

interface LanguageContextType {
  locale: Locale
  t: (key: string) => string
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined)

export function LanguageProvider({ children }: { children: ReactNode }) {
  const catalog = useMemo<Partial<Record<Locale, Messages>>>(
    () => ({ [defaultLocale]: getDefaultLocaleMessages() }),
    [],
  )
  const t = useCallback(
    (key: string) => translateKey(key, defaultLocale, catalog),
    [catalog],
  )

  return (
    <LanguageContext.Provider value={{ locale: defaultLocale, t }}>
      <div style={{ minHeight: '100vh' }}>{children}</div>
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const context = useContext(LanguageContext)

  if (context === undefined) {
    const catalog = { [defaultLocale]: getDefaultLocaleMessages() }
    return {
      locale: defaultLocale,
      t: (key: string) => translateKey(key, defaultLocale, catalog),
    }
  }

  return context
}

export function useTranslation() {
  const context = useContext(LanguageContext)

  if (!context) {
    return {
      t: (key: string) => key,
      locale: defaultLocale as Locale,
    }
  }

  return {
    t: context.t,
    locale: context.locale,
  }
}