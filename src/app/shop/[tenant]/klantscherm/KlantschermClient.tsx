'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import {
  isKassaCustomerDisplayMessage,
  kassaCustomerDisplayChannelName,
  kassaKlantschermLocalPayloadKey,
  readKassaKlantschermLocalPayload,
  type KassaCustomerDisplayMessage,
} from '@/lib/kassa-customer-display'
import { readKlantschermSessionToken } from '@/lib/klantscherm-session-token'
import { positionCustomerDisplayWindow } from '@/lib/kassa-customer-display-window'
import { KLANTSCHERM_NL } from '@/lib/klantscherm-nl-copy'
import { KlantschermSlideshow } from '@/components/klantscherm/KlantschermSlideshow'
import { klantschermSlideshowRefreshChannel } from '@/lib/klantscherm-slideshow-server'
import type { KlantschermPromoSlide } from '@/lib/klantscherm-custom-promos'
import { KlantschermQrPayView } from '@/components/klantscherm/KlantschermQrPayView'
import { KlantschermDisplayShell } from '@/components/klantscherm/KlantschermDisplayShell'

function klantschermOrderDensityStyle(lineCount: number) {
  if (lineCount <= 6) {
    return {
      shellPad: 'px-3 py-4 sm:px-5 sm:py-6 md:px-8 md:py-8',
      headerWrap: 'mb-5 border-b border-white/20 pb-5 sm:mb-6 sm:pb-6',
      businessName: 'text-[clamp(1.75rem,4vw,2.75rem)] font-black tracking-tight text-white',
      phaseTitle: 'mt-2 text-[clamp(1.1rem,2.5vw,1.5rem)] font-medium text-orange-100/90',
      listGap: 'gap-2 sm:gap-3',
      row:
        'flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-white/10 pb-3 text-[clamp(1rem,2.2vw,1.35rem)] leading-snug',
      footerWrap: 'mt-auto border-t border-white/20 pt-5 sm:pt-6',
      totalCart:
        'flex items-center justify-between text-[clamp(1.35rem,3.2vw,2.25rem)] font-black text-white',
    }
  }
  return {
    shellPad: 'px-2 py-2 sm:px-3 sm:py-4',
    headerWrap: 'mb-2 border-b border-white/25 pb-2 sm:mb-3',
    businessName: 'text-lg font-black sm:text-xl',
    phaseTitle: 'mt-1 text-sm font-semibold text-white/90',
    listGap: 'gap-1',
    row:
      'flex flex-wrap items-baseline justify-between gap-x-2 border-b border-white/15 pb-1 text-xs sm:text-sm',
    footerWrap: 'mt-auto border-t border-white/25 pt-2 sm:pt-3',
    totalCart: 'flex items-center justify-between text-base font-black sm:text-lg',
  }
}

type QrSession = {
  qrPayload: string
  amount: number
  iban?: string
  beneficiaryName?: string
}

export function KlantschermClient({ tenant }: { tenant: string }) {
  const searchParams = useSearchParams()
  const tokenFromUrl = searchParams.get('t')?.trim() ?? ''
  const sessionToken =
    tokenFromUrl || (typeof window !== 'undefined' ? readKlantschermSessionToken(tenant) : '')

  const [msg, setMsg] = useState<KassaCustomerDisplayMessage | null>(null)
  const [tenantBusinessName, setTenantBusinessName] = useState('')
  const [slideshowSlides, setSlideshowSlides] = useState<KlantschermPromoSlide[]>([])
  const [qrSession, setQrSession] = useState<QrSession | null>(null)
  const [qrState, setQrState] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle')
  const [qrFailureMessage, setQrFailureMessage] = useState<string | undefined>()
  const qrCreateKeyRef = useRef<string>('')

  const channelName = useMemo(() => {
    if (!sessionToken) return null
    return kassaCustomerDisplayChannelName(tenant, sessionToken)
  }, [tenant, sessionToken])

  useEffect(() => {
    if (!sessionToken) return
    const applyFromLocalStorage = () => {
      const local = readKassaKlantschermLocalPayload(tenant, sessionToken)
      if (local) setMsg(local)
    }
    applyFromLocalStorage()
    const storageKey = kassaKlantschermLocalPayloadKey(tenant, sessionToken)
    const onStorage = (e: StorageEvent) => {
      if (e.key !== storageKey) return
      applyFromLocalStorage()
    }
    window.addEventListener('storage', onStorage)
    const pollId = window.setInterval(applyFromLocalStorage, 1_000)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.clearInterval(pollId)
    }
  }, [tenant, sessionToken])

  useEffect(() => {
    if (!channelName || typeof BroadcastChannel === 'undefined') return
    const bc = new BroadcastChannel(channelName)
    bc.onmessage = (ev: MessageEvent<unknown>) => {
      const data = ev.data
      if (!isKassaCustomerDisplayMessage(data)) return
      if (data.tenantSlug !== tenant) return
      setMsg(data)
    }
    return () => {
      bc.close()
    }
  }, [channelName, tenant])

  const checkoutShowQr = msg?.phase === 'checkout' && msg.showKlantschermQr === true
  const qrPayAmount =
    msg?.phase === 'checkout' ? (msg.qrPayAmount ?? msg.totalInclVat) : 0

  useEffect(() => {
    if (!sessionToken) return
    let cancelled = false

    const applySlideshowJson = (json: {
      slides?: KlantschermPromoSlide[]
      klantschermEnabled?: boolean
      businessName?: string | null
    }) => {
      if (cancelled) return
      const bn = String(json.businessName ?? '').trim()
      if (bn) setTenantBusinessName(bn)
      if (!Array.isArray(json.slides)) return
      const next = json.slides.filter((s) => s?.url && s.type === 'image')
      setSlideshowSlides((prev) => {
        const prevKey = prev.map((s) => `${s.sort}:${s.url}`).join('|')
        const nextKey = next.map((s) => `${s.sort}:${s.url}`).join('|')
        if (prevKey === nextKey) return prev
        return next
      })
    }

    const loadSlides = () => {
      void fetch(
        `/api/shop/${encodeURIComponent(tenant)}/klantscherm/slideshow?v=2&_=${Date.now()}`,
        {
          cache: 'no-store',
          credentials: 'include',
        },
      )
        .then(async (r) => {
          const json = (await r.json()) as {
            ok?: boolean
            slides?: KlantschermPromoSlide[]
            klantschermEnabled?: boolean
            businessName?: string | null
          }
          if (!r.ok || json.ok === false) return
          applySlideshowJson(json)
        })
        .catch(() => {})
    }

    loadSlides()
    const intervalId = window.setInterval(loadSlides, 15_000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') loadSlides()
    }
    document.addEventListener('visibilitychange', onVisible)

    let refreshBc: BroadcastChannel | null = null
    if (typeof BroadcastChannel !== 'undefined') {
      refreshBc = new BroadcastChannel(klantschermSlideshowRefreshChannel(tenant))
      refreshBc.onmessage = (ev: MessageEvent<unknown>) => {
        const data = ev.data as { type?: string }
        if (data?.type === 'reload-slideshow') loadSlides()
      }
    }

    return () => {
      cancelled = true
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', onVisible)
      refreshBc?.close()
    }
  }, [tenant, sessionToken])

  useLayoutEffect(() => {
    if (!sessionToken || typeof document === 'undefined') return
    const el = document.documentElement
    const req = el.requestFullscreen as ((options?: FullscreenOptions) => Promise<void>) | undefined
    if (req) void req.call(el, { navigationUI: 'hide' }).catch(() => {})
  }, [sessionToken])

  useEffect(() => {
    if (!sessionToken) return
    let cancelled = false
    const delays = [0, 80, 200, 450, 900]
    const run = async () => {
      for (const ms of delays) {
        if (cancelled) return
        if (ms > 0) await new Promise((r) => setTimeout(r, ms))
        if (cancelled) return
        await positionCustomerDisplayWindow(window)
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [sessionToken])

  useEffect(() => {
    if (!checkoutShowQr) {
      setQrSession(null)
      setQrState('idle')
      setQrFailureMessage(undefined)
      qrCreateKeyRef.current = ''
      return
    }
    const amount = qrPayAmount
    const key = `${amount}-${msg?.phase === 'checkout' ? msg.lines.length : 0}`
    if (qrCreateKeyRef.current === key && qrSession) return
    qrCreateKeyRef.current = key
    setQrState('loading')
    setQrFailureMessage(undefined)
    let cancelled = false
    const runQrCreate = async () => {
      const delays = [0, 800, 2_000]
      for (let attempt = 0; attempt < delays.length; attempt++) {
        if (cancelled) return
        if (delays[attempt] > 0) await new Promise((r) => setTimeout(r, delays[attempt]))
        if (cancelled) return
        try {
          const r = await fetch(`/api/shop/${encodeURIComponent(tenant)}/klantscherm/qr/create`, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ amount }),
          })
          const json = (await r.json()) as {
            ok?: boolean
            error?: string
            qr_payload?: string
            iban?: string
            beneficiary_name?: string
          }
          if (cancelled) return
          if (json.ok && json.qr_payload) {
            setQrSession({
              qrPayload: json.qr_payload,
              amount,
              iban: json.iban,
              beneficiaryName: json.beneficiary_name,
            })
            setQrState('ready')
            return
          }
          const hardFail =
            json.error === 'iban_missing' ||
            json.error === 'invalid_iban' ||
            json.error === 'invalid_amount'
          if (hardFail) {
            setQrState('failed')
            if (json.error === 'iban_missing' || json.error === 'invalid_iban') {
              setQrFailureMessage(
                json.error === 'invalid_iban'
                  ? 'Ongeldig IBAN-formaat. Gebruik BE + 14 cijfers (bv. BE68 5390 0754 7034), niet alleen een oud rekeningnummer.'
                  : KLANTSCHERM_NL.qrIbanMissing,
              )
            } else {
              setQrFailureMessage(KLANTSCHERM_NL.qrCreateFailed)
            }
            return
          }
        } catch {
          /* retry */
        }
      }
      if (!cancelled) {
        setQrState('failed')
        setQrFailureMessage(KLANTSCHERM_NL.qrCreateFailed)
      }
    }
    void runQrCreate()
    return () => {
      cancelled = true
    }
  }, [checkoutShowQr, qrPayAmount, msg, tenant])

  const formatMoney = (n: number) =>
    new Intl.NumberFormat('nl-BE', { style: 'currency', currency: 'EUR' }).format(n)

  const slugDisplayName = tenant
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')

  const welcomeBusinessName =
    msg?.businessName?.trim() || tenantBusinessName.trim() || slugDisplayName

  const welcomeIdleView = (
    <KlantschermDisplayShell className="items-center justify-center gap-4 px-6 py-8 text-center">
      <p className="max-w-[96vw] text-[clamp(1.5rem,4vw,2.25rem)] font-semibold text-white/90">
        {KLANTSCHERM_NL.welcomePrefix}
      </p>
      <p className="max-w-[96vw] text-[clamp(2rem,7vw,4.5rem)] font-black leading-tight text-white">
        {welcomeBusinessName}
      </p>
    </KlantschermDisplayShell>
  )

  const shellCart =
    'box-border flex min-h-0 w-full flex-1 flex-col overflow-y-auto bg-black px-3 py-4 text-white sm:px-5 sm:py-6 md:px-8 md:py-8'
  const shellFill = 'flex min-h-0 w-full flex-1 flex-col bg-black'

  if (!sessionToken) {
    return (
      <div className={`${shellCart} items-center justify-center text-center`}>
        <p className="text-xl font-semibold sm:text-2xl">{KLANTSCHERM_NL.missingToken}</p>
      </div>
    )
  }

  if (msg?.phase === 'thankYou') {
    return (
      <KlantschermDisplayShell className="items-center justify-center gap-8 px-6 py-8 text-center">
        <p className="max-w-[96vw] text-[clamp(2rem,6vw,4.25rem)] font-black leading-tight text-emerald-300">
          {KLANTSCHERM_NL.paymentSuccessTitle}
        </p>
        <p className="max-w-[96vw] text-[clamp(1.35rem,3.8vw,2.75rem)] font-semibold text-white/95">
          {KLANTSCHERM_NL.thankYouClosing}
        </p>
        {msg.dineInSubtitle ? (
          <p className="max-w-2xl text-lg font-medium text-white/75">{msg.dineInSubtitle}</p>
        ) : null}
      </KlantschermDisplayShell>
    )
  }

  if (!msg || msg.phase === 'idle') {
    if (slideshowSlides.length > 0) {
      return (
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          <KlantschermSlideshow slides={slideshowSlides} />
        </div>
      )
    }
    return welcomeIdleView
  }

  if (msg.phase !== 'cart' && msg.phase !== 'checkout') {
    return <div className={shellFill} />
  }

  const lines = msg.lines
  const isCheckout = msg.phase === 'checkout'
  const title = isCheckout ? KLANTSCHERM_NL.checkoutTitle : KLANTSCHERM_NL.yourOrder
  const d = klantschermOrderDensityStyle(lines.length)

  if (isCheckout && msg.showKlantschermQr) {
    const viewStatus =
      qrState === 'ready' ? 'ready' : qrState === 'failed' ? 'failed' : 'loading'
    return (
      <KlantschermQrPayView
        amount={qrPayAmount}
        qrPayload={qrSession?.qrPayload ?? ''}
        iban={qrSession?.iban}
        beneficiaryName={qrSession?.beneficiaryName}
        status={viewStatus}
        failureMessage={qrFailureMessage}
      />
    )
  }

  return (
    <KlantschermDisplayShell>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-[3vmin] py-[4vmin]">
        <div className="flex min-h-0 w-full max-w-3xl flex-1 flex-col overflow-hidden rounded-[1.75rem] border border-white/35 bg-white/20 px-6 py-7 shadow-[0_32px_90px_rgba(49,46,129,0.45)] backdrop-blur-xl sm:rounded-[2rem] sm:px-10 sm:py-9">
          <header className={`text-center ${d.headerWrap}`}>
            <h1 className={d.businessName}>{msg.businessName}</h1>
            <p className={d.phaseTitle}>{title}</p>
            {msg.dineInSubtitle ? (
              <p className="mt-2 text-sm font-medium text-white/75">{msg.dineInSubtitle}</p>
            ) : null}
          </header>

          {lines.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-[clamp(1.25rem,3vw,1.75rem)] font-semibold text-white/90">
                {KLANTSCHERM_NL.welcomePrefix}
              </p>
              <p className="mt-2 text-[clamp(1.5rem,4vw,2.5rem)] font-black text-white">
                {msg.businessName?.trim() || welcomeBusinessName}
              </p>
            </div>
          ) : (
            <ul className={`flex min-h-0 flex-1 flex-col ${d.listGap} overflow-y-auto`}>
              {lines.map((line, idx) => (
                <li key={`${idx}-${line.label}`} className={d.row}>
                  <span className="min-w-0 flex-1 break-words font-medium text-white/95">
                    <span className="text-orange-200/90">{line.qty} × </span>
                    {line.label}
                  </span>
                  <span className="shrink-0 font-bold tabular-nums text-white">{formatMoney(line.lineTotal)}</span>
                </li>
              ))}
            </ul>
          )}

          <footer className={d.footerWrap}>
            <div className={d.totalCart}>
              <span className="text-white/90">{KLANTSCHERM_NL.totalInclVat}</span>
              <span className="tabular-nums">{formatMoney(msg.totalInclVat)}</span>
            </div>
          </footer>
        </div>
      </div>
    </KlantschermDisplayShell>
  )
}
