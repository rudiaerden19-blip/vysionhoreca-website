'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { RetailChristmasSleighSvg } from '@/components/retail-kassa/RetailChristmasSleighSvg'
import styles from '@/components/retail-kassa/retail-kassa-christmas-sleigh.module.css'
import {
  kassaSeasonalSleighAlreadyPlayed,
  markKassaSeasonalSleighPlayed,
} from '@/lib/kassa-seasonal-sleigh'

const PASS_MS = 9_500

export function RetailKassaChristmasSleighOverlay({
  enabled,
  layoutReady,
  tenantSlug,
}: {
  enabled: boolean
  layoutReady: boolean
  tenantSlug: string
}) {
  const [passKey, setPassKey] = useState(0)
  const [active, setActive] = useState(false)
  const [mounted, setMounted] = useState(false)
  const startedPassRef = useRef(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!enabled || !layoutReady || !tenantSlug.trim()) return
    if (kassaSeasonalSleighAlreadyPlayed(tenantSlug) || startedPassRef.current) return

    let hideTimer: number | undefined
    let rafInner: number | undefined
    let cancelled = false

    const runPass = () => {
      if (cancelled || startedPassRef.current || kassaSeasonalSleighAlreadyPlayed(tenantSlug)) {
        return
      }
      startedPassRef.current = true
      markKassaSeasonalSleighPlayed(tenantSlug)
      setPassKey((k) => k + 1)
      setActive(true)
      hideTimer = window.setTimeout(() => setActive(false), PASS_MS)
    }

    const rafOuter = requestAnimationFrame(() => {
      rafInner = requestAnimationFrame(() => runPass())
    })
    const fallbackTimer = window.setTimeout(() => runPass(), 120)

    return () => {
      cancelled = true
      cancelAnimationFrame(rafOuter)
      if (rafInner != null) cancelAnimationFrame(rafInner)
      window.clearTimeout(fallbackTimer)
      if (hideTimer) window.clearTimeout(hideTimer)
    }
  }, [enabled, layoutReady, tenantSlug])

  if (!mounted || !enabled || !active) return null

  return createPortal(
    <div
      className="pointer-events-none fixed inset-0 z-[9998] overflow-hidden"
      aria-hidden
      data-testid="retail-christmas-sleigh-overlay"
    >
      <div key={passKey} className={styles.track}>
        <div className={styles.scene}>
          <div className={styles.convoy}>
            <RetailChristmasSleighSvg />
          </div>
          <div className={styles.banner} data-testid="retail-christmas-sleigh-banner">
            <p>Vysion wenst u</p>
            <p>prettige feestdagen</p>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}