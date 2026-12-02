'use client'

import type { MutableRefObject } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  KASSA_CUSTOMER_DISPLAY_THANK_YOU_MS,
  isKlantschermQrPayStatusMessage,
  kassaCustomerDisplayChannelName,
  writeKassaKlantschermLocalPayload,
  type KassaCustomerDisplayMessage,
} from '@/lib/kassa-customer-display'
import {
  createKlantschermSessionToken,
  getOrCreateKlantschermSessionToken,
  klantschermAutoOpenSessionKey,
  klantschermPublicUrl,
  klantschermStorageKey,
  readKlantschermSessionToken,
  writeKlantschermSessionToken,
} from '@/lib/klantscherm-session-token'
import {
  applyCustomerDisplayWindowBounds,
  buildCustomerDisplayPopupFeatures,
  heuristicSecondaryBoundsSync,
  prefetchCustomerDisplayBounds,
  positionCustomerDisplayWindow,
  pulseApplyCustomerDisplayBounds,
  readCachedSecondaryBounds,
  resolveSecondaryBoundsViaApi,
  writeCachedSecondaryBounds,
} from '@/lib/kassa-customer-display-window'

export type KlantschermQrPayAlertStatus = 'paid' | 'failed' | 'canceled'

export function useKassaKlantschermBroadcast(opts: {
  tenant: string
  klantschermEnabled: boolean
  /** tenant settings geladen — voorkomt auto-open vóór businessName bekend is. */
  tenantReady: boolean
  businessName: string
  t: (key: string) => string
  messageRef: MutableRefObject<() => KassaCustomerDisplayMessage>
  /** Extra deps voor sync-effect. */
  syncDeps: readonly unknown[]
  listenQrPayStatus?: boolean
}) {
  const {
    tenant,
    klantschermEnabled,
    tenantReady,
    businessName,
    t,
    messageRef,
    syncDeps,
    listenQrPayStatus = false,
  } = opts

  const [customerDisplayToken, setCustomerDisplayToken] = useState<string | null>(null)
  const [customerDisplayShowQr, setCustomerDisplayShowQr] = useState(false)
  const [customerDisplayThankYou, setCustomerDisplayThankYou] = useState<{
    total: number
    until: number
  } | null>(null)
  const [klantschermQrPayAlert, setKlantschermQrPayAlert] = useState<KlantschermQrPayAlertStatus | null>(
    null,
  )
  const customerDisplayBcRef = useRef<BroadcastChannel | null>(null)

  useEffect(() => {
    if (!tenantReady) return
    if (!klantschermEnabled) {
      setCustomerDisplayToken(null)
      return
    }
    setCustomerDisplayToken(getOrCreateKlantschermSessionToken(tenant))
  }, [tenant, klantschermEnabled, tenantReady])

  useEffect(() => {
    if (!klantschermEnabled) return
    const key = klantschermStorageKey(tenant)
    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== key) return
      const next = ev.newValue?.trim()
      if (next) setCustomerDisplayToken(next)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [tenant, klantschermEnabled])

  useEffect(() => {
    if (!klantschermEnabled) return
    void prefetchCustomerDisplayBounds(window)
  }, [tenant, klantschermEnabled])

  useEffect(() => {
    if (!klantschermEnabled || !customerDisplayToken) {
      customerDisplayBcRef.current?.close()
      customerDisplayBcRef.current = null
      return
    }
    if (typeof BroadcastChannel === 'undefined') {
      customerDisplayBcRef.current = null
      return
    }
    const name = kassaCustomerDisplayChannelName(tenant, customerDisplayToken)
    customerDisplayBcRef.current?.close()
    const bc = new BroadcastChannel(name)
    if (listenQrPayStatus) {
      bc.onmessage = (ev: MessageEvent<unknown>) => {
        const data = ev.data
        if (!isKlantschermQrPayStatusMessage(data)) return
        if (data.tenantSlug !== tenant) return
        setKlantschermQrPayAlert(data.status)
      }
    }
    customerDisplayBcRef.current = bc
    try {
      const message = messageRef.current()
      bc.postMessage(message)
      writeKassaKlantschermLocalPayload(tenant, customerDisplayToken, message)
    } catch {
      /* ignore */
    }
    return () => {
      customerDisplayBcRef.current?.close()
      customerDisplayBcRef.current = null
    }
  }, [tenant, customerDisplayToken, klantschermEnabled, listenQrPayStatus, messageRef])

  useEffect(() => {
    if (!customerDisplayThankYou) return
    const ms = customerDisplayThankYou.until - Date.now()
    if (ms <= 0) {
      setCustomerDisplayThankYou(null)
      return
    }
    const id = window.setTimeout(() => setCustomerDisplayThankYou(null), ms)
    return () => window.clearTimeout(id)
  }, [customerDisplayThankYou])

  const showKlantschermThankYou = useCallback(
    (paidTotal: number) => {
      if (!klantschermEnabled) return
      const totalInclVat = Math.round(paidTotal * 100) / 100
      const until = Date.now() + KASSA_CUSTOMER_DISPLAY_THANK_YOU_MS
      setCustomerDisplayThankYou({ total: totalInclVat, until })
      const bc = customerDisplayBcRef.current
      if (!bc || !customerDisplayToken) return
      const msg: KassaCustomerDisplayMessage = {
        v: 1,
        phase: 'thankYou',
        tenantSlug: tenant,
        businessName,
        totalInclVat,
      }
      try {
        bc.postMessage(msg)
        writeKassaKlantschermLocalPayload(tenant, customerDisplayToken, msg)
      } catch {
        /* ignore */
      }
    },
    [klantschermEnabled, customerDisplayToken, tenant, businessName],
  )

  const openKlantschermWindow = useCallback(() => {
    if (typeof window === 'undefined' || !klantschermEnabled) return
    let tok = customerDisplayToken ?? readKlantschermSessionToken(tenant)
    if (!tok) {
      tok = createKlantschermSessionToken()
      writeKlantschermSessionToken(tenant, tok)
      setCustomerDisplayToken(tok)
    }
    const url = klantschermPublicUrl(tenant, tok, window.location.origin)
    const winName = `vysion_klantscherm_${tenant}`

    const cached = readCachedSecondaryBounds()
    const heuristic = heuristicSecondaryBoundsSync(window.screen)
    const syncBounds = cached ?? heuristic

    let features =
      'popup=yes,width=520,height=380,menubar=no,toolbar=no,location=no,status=no,scrollbars=yes,resizable=yes'
    if (syncBounds) {
      features = buildCustomerDisplayPopupFeatures(syncBounds)
    }

    const w = window.open(url, winName, features)
    if (!w) {
      window.alert(t('kassaApp.customerDisplayOpenFailed'))
      return
    }

    if (syncBounds) {
      applyCustomerDisplayWindowBounds(w, syncBounds)
      pulseApplyCustomerDisplayBounds(w, syncBounds, 12_000)
    }

    const reposition = async () => {
      const fresh = await resolveSecondaryBoundsViaApi(window)
      const bounds = fresh ?? syncBounds
      if (fresh) writeCachedSecondaryBounds(fresh)
      if (bounds && !w.closed) {
        pulseApplyCustomerDisplayBounds(w, bounds, 12_000)
        await positionCustomerDisplayWindow(w)
        await new Promise((r) => setTimeout(r, 120))
        await positionCustomerDisplayWindow(w)
      }
    }
    void reposition()
  }, [tenant, customerDisplayToken, klantschermEnabled, t])

  useEffect(() => {
    if (!klantschermEnabled || typeof window === 'undefined' || !tenantReady) return
    const sk = klantschermAutoOpenSessionKey(tenant)
    try {
      if (sessionStorage.getItem(sk) === '1') return
    } catch {
      return
    }
    const id = window.setTimeout(() => {
      openKlantschermWindow()
      try {
        sessionStorage.setItem(sk, '1')
      } catch {
        /* ignore */
      }
    }, 900)
    return () => window.clearTimeout(id)
  }, [klantschermEnabled, tenant, tenantReady, openKlantschermWindow])

  useEffect(() => {
    if (!customerDisplayToken || !klantschermEnabled) return
    const push = () => {
      const message = messageRef.current()
      try {
        customerDisplayBcRef.current?.postMessage(message)
        if (customerDisplayToken) {
          writeKassaKlantschermLocalPayload(tenant, customerDisplayToken, message)
        }
      } catch {
        /* ignore */
      }
    }
    const tmr = window.setTimeout(push, 60)
    const heartbeat = window.setInterval(push, 2_000)
    return () => {
      window.clearTimeout(tmr)
      window.clearInterval(heartbeat)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- syncDeps supplied by caller
  }, [
    tenant,
    customerDisplayToken,
    klantschermEnabled,
    messageRef,
    customerDisplayShowQr,
    customerDisplayThankYou,
    ...syncDeps,
  ])

  return {
    customerDisplayShowQr,
    setCustomerDisplayShowQr,
    customerDisplayThankYou,
    showKlantschermThankYou,
    openKlantschermWindow,
    klantschermQrPayAlert,
    setKlantschermQrPayAlert,
  }
}