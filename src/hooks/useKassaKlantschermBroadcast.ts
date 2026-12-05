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
  getOrCreateKlantschermSessionToken,
  klantschermStorageKey,
  readKlantschermSessionToken,
} from '@/lib/klantscherm-session-token'
import { prefetchCustomerDisplayBounds } from '@/lib/kassa-customer-display-window'
import {
  probeKlantschermPopup,
  syncOpenKlantschermPopup,
} from '@/lib/open-klantscherm-popup'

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
  /** Alleen winkelkassa: minder CPU/GPU (sync bij wijziging, geen 12s popup-watchdog). */
  profile?: 'default' | 'retail'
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
    profile = 'default',
  } = opts
  const retailProfile = profile === 'retail'
  const retailPopupOpts = retailProfile ? { retailLightPulse: true as const } : undefined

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
  const lastPushedPayloadRef = useRef<string>('')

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

  const openKlantschermWindow = useCallback((): boolean => {
    if (typeof window === 'undefined' || !klantschermEnabled) return false
    const w = syncOpenKlantschermPopup(
      tenant,
      retailProfile ? { ...retailPopupOpts, forceOpen: true } : retailPopupOpts,
    )
    if (!w) {
      window.alert(t('kassaApp.customerDisplayOpenFailed'))
      return false
    }
    const tok = readKlantschermSessionToken(tenant)
    if (tok && tok !== customerDisplayToken) setCustomerDisplayToken(tok)
    return true
  }, [tenant, customerDisplayToken, klantschermEnabled, retailPopupOpts, t])

  useEffect(() => {
    if (retailProfile) return
    if (!klantschermEnabled || typeof window === 'undefined' || !tenantReady) return

    const ensureOpen = () => {
      if (probeKlantschermPopup(tenant)) return
      openKlantschermWindow()
    }

    const bootDelays = [200, 1_200, 3_500]
    const bootIds = bootDelays.map((ms) => window.setTimeout(ensureOpen, ms))

    const watchdog = window.setInterval(() => {
      if (probeKlantschermPopup(tenant)) return
      openKlantschermWindow()
    }, 12_000)

    ensureOpen()

    return () => {
      bootIds.forEach((id) => window.clearTimeout(id))
      window.clearInterval(watchdog)
    }
  }, [klantschermEnabled, retailProfile, tenant, tenantReady, openKlantschermWindow])

  useEffect(() => {
    if (!customerDisplayToken || !klantschermEnabled) return
    const push = () => {
      const message = messageRef.current()
      const payload = JSON.stringify(message)
      if (retailProfile && payload === lastPushedPayloadRef.current) return
      lastPushedPayloadRef.current = payload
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
    const heartbeat = retailProfile ? null : window.setInterval(push, 1_000)
    return () => {
      window.clearTimeout(tmr)
      if (heartbeat != null) window.clearInterval(heartbeat)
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