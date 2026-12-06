'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import styles from '@/components/retail-kassa/retail-kassa-christmas-sleigh.module.css'

const SLEIGH_BANNER_LINES = ['Vysion wenst u', 'prettige feestdagen'] as const

const PASS_MS = 9_500

export function RetailKassaChristmasSleighOverlay({
  enabled,
  layoutReady,
}: {
  enabled: boolean
  layoutReady: boolean
}) {
  const [passKey, setPassKey] = useState(0)
  const [active, setActive] = useState(false)
  const [mounted, setMounted] = useState(false)
  /** Pas na daadwerkelijke start — voorkomt Strict Mode cleanup vóór eerste frame. */
  const startedThisMountRef = useRef(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!enabled || !layoutReady || startedThisMountRef.current) return

    let hideTimer: number | undefined
    let rafInner: number | undefined
    let cancelled = false

    const runPass = () => {
      if (cancelled || startedThisMountRef.current) return
      startedThisMountRef.current = true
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
  }, [enabled, layoutReady])

  if (!mounted || !enabled || !active) return null

  return createPortal(
    <div
      className="pointer-events-none fixed inset-0 z-[9998] overflow-hidden"
      aria-hidden
      data-testid="retail-christmas-sleigh-overlay"
    >
      <div key={passKey} className={styles.track}>
        <svg viewBox="0 0 320 88" className="h-auto w-full" role="presentation">
          <ellipse cx="42" cy="52" rx="22" ry="14" fill="#c4956a" />
          <ellipse cx="22" cy="48" rx="14" ry="10" fill="#b8845a" />
          <path
            d="M38 42c8-10 18-14 28-12 6 1 10 6 8 12-2 6-12 10-22 8"
            fill="#c4956a"
          />
          <ellipse cx="255" cy="56" rx="20" ry="12" fill="#c4956a" />
          <ellipse cx="280" cy="52" rx="16" ry="10" fill="#b8845a" />
          <path d="M248 50h42l6 8H244z" fill="#9a1b2e" />
          <path d="M244 58h52l-4 10H236z" fill="#b8860b" />
          <path d="M232 68h76c6 0 8 6 2 8H226c-4 0-4-6 6-8z" fill="#6b4a2a" />
          <circle cx="72" cy="38" r="14" fill="#fce8dc" />
          <path d="M58 34c4-8 14-10 22-6 4 2 6 6 4 10" fill="#c41e3a" />
          <circle cx="66" cy="36" r="2" fill="#1a1a1a" />
          <circle cx="78" cy="36" r="2" fill="#1a1a1a" />
          <circle cx="72" cy="42" r="3" fill="#f4a9a0" opacity="0.9" />
          <rect x="64" y="48" width="16" height="12" rx="2" fill="#c41e3a" />
          <path d="M60 58h24v6H58c-2 0-2-4 2-6z" fill="#1a1a1a" />
          <rect x="88" y="40" width="140" height="28" rx="6" fill="#9a1b2e" />
          <path d="M88 52h140v10H88z" fill="#7a1524" />
          <path d="M100 44h20v16h-12c-6 0-8-6-8-16z" fill="#ffd166" />
          <text x="96" y="50" fill="#fff8e7" fontSize="7.5" fontWeight="700">
            {SLEIGH_BANNER_LINES.map((line, i) => (
              <tspan key={line} x="96" dy={i === 0 ? 0 : 9}>
                {line}
              </tspan>
            ))}
          </text>
          <circle cx="20" cy="16" r="3" fill="#fff" opacity="0.85" />
          <circle cx="180" cy="12" r="2.5" fill="#fff" opacity="0.7" />
          <circle cx="260" cy="20" r="3" fill="#fff" opacity="0.8" />
        </svg>
      </div>
    </div>,
    document.body,
  )
}