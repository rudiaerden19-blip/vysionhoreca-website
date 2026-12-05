'use client'

import { useEffect, useRef } from 'react'
import { isKlantschermAliveRecently } from '@/lib/klantscherm-alive'
import {
  probeKlantschermPopup,
  syncOpenKlantschermPopup,
  type KlantschermPopupOpenOpts,
} from '@/lib/open-klantscherm-popup'
import {
  clearCachedSecondaryBounds,
  isExtendedDesktopSync,
  prefetchCustomerDisplayBounds,
} from '@/lib/kassa-customer-display-window'

const WATCHDOG_MS = 45_000
const BOOT_RETRIES_MS = [0, 1_500] as const

const RETAIL_POPUP_OPTS: KlantschermPopupOpenOpts = { retailLightPulse: true }

/**
 * Retail: klantscherm mag niet wegvallen — één rustige watchdog (geen dubbele 8s+12s met broadcast).
 */
export function useRetailKlantschermGuard(tenant: string, enabled: boolean): void {
  const userOpenRef = useRef(false)

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return

    void prefetchCustomerDisplayBounds(window)

    const open = () => {
      if (!isExtendedDesktopSync(window.screen)) {
        clearCachedSecondaryBounds()
        try {
          window.focus()
        } catch {
          /* ignore */
        }
        return true
      }
      if (probeKlantschermPopup(tenant)) return true
      if (isKlantschermAliveRecently(tenant)) return true
      return syncOpenKlantschermPopup(tenant, RETAIL_POPUP_OPTS) != null
    }

    const bootTimers = BOOT_RETRIES_MS.map((ms) => window.setTimeout(() => open(), ms))

    const watchdog = window.setInterval(() => {
      if (probeKlantschermPopup(tenant)) return
      if (isKlantschermAliveRecently(tenant)) return
      open()
    }, WATCHDOG_MS)

    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      if (probeKlantschermPopup(tenant) || isKlantschermAliveRecently(tenant)) return
      if (!userOpenRef.current) return
      open()
    }

    const onFocus = () => {
      userOpenRef.current = true
      if (probeKlantschermPopup(tenant) || isKlantschermAliveRecently(tenant)) return
      open()
    }

    let resizeTimer = 0
    const onResize = () => {
      window.clearTimeout(resizeTimer)
      resizeTimer = window.setTimeout(() => open(), 400)
    }

    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('resize', onResize)

    open()

    return () => {
      bootTimers.forEach((id) => window.clearTimeout(id))
      window.clearInterval(watchdog)
      window.clearTimeout(resizeTimer)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('resize', onResize)
    }
  }, [tenant, enabled])
}