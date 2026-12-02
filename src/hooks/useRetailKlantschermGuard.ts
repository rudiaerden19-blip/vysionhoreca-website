'use client'

import { useEffect } from 'react'
import {
  ensureKlantschermPopupOpen,
  probeKlantschermPopup,
  syncOpenKlantschermPopup,
} from '@/lib/open-klantscherm-popup'
import { prefetchCustomerDisplayBounds } from '@/lib/kassa-customer-display-window'

const WATCHDOG_MS = 8_000
const BOOT_RETRIES_MS = [0, 600, 1_800, 4_500, 10_000] as const

/**
 * Retail: klantscherm mag niet wegvallen — heropen bij start, focus en periodiek.
 */
export function useRetailKlantschermGuard(tenant: string, enabled: boolean): void {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return

    void prefetchCustomerDisplayBounds(window)

    const open = () => {
      if (probeKlantschermPopup(tenant)) return true
      return syncOpenKlantschermPopup(tenant) != null
    }

    const bootTimers = BOOT_RETRIES_MS.map((ms) => window.setTimeout(() => open(), ms))

    const watchdog = window.setInterval(() => {
      if (!probeKlantschermPopup(tenant)) open()
    }, WATCHDOG_MS)

    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      ensureKlantschermPopupOpen(tenant)
    }
    const onFocus = () => ensureKlantschermPopupOpen(tenant)

    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisible)

    open()

    return () => {
      bootTimers.forEach((id) => window.clearTimeout(id))
      window.clearInterval(watchdog)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [tenant, enabled])
}