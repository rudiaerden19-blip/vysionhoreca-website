'use client'

import { useEffect, useRef } from 'react'
import type { KassaRegisterOrderType } from '@/lib/kassa-cart-types'
import type { FloorPlanZone } from '@/lib/kassa-floor-plan-zone'
import { tableOrderMapKey } from '@/lib/kassa-floor-plan-zone'
import { normalizeKassaTableNumber } from '@/lib/kassa-table-park-flow'
import { mergeCartLinesForTable } from '@/lib/kassa-table-cart-merge'
import type { KassaCartItem } from '@/lib/kassa-cart-types'
import {
  OH_GREEN_MIRROR_PERSIST_DEBOUNCE_MS,
  OH_GREEN_MIRROR_POLL_MS,
  OH_GREEN_MIRROR_PULL_EVENT,
} from '@/lib/kassa-oh-green-multi-sync'
import { postOhGreenMirrorOpenTableDraft } from '@/lib/kassa-oh-green-mirror-client'

export type UseOhGreenKassaMirrorArgs = {
  enabled: boolean
  tenant: string
  orderType: KassaRegisterOrderType
  tableNumber: string
  dineInFloorZone: FloorPlanZone
  cart: KassaCartItem[]
  tableOrders: Record<string, KassaCartItem[]>
  tableOrdersRef: React.MutableRefObject<Record<string, KassaCartItem[]>>
  persistTimersRef: React.MutableRefObject<Record<string, ReturnType<typeof setTimeout>>>
  mirrorPersistInflightRef: React.MutableRefObject<Set<string>>
  pendingTableOrderLinesRef: React.MutableRefObject<Record<string, KassaCartItem[]>>
  pullFromServer: () => void
}

export function useOhGreenKassaMirror({
  enabled,
  tenant,
  orderType,
  tableNumber,
  dineInFloorZone,
  cart,
  tableOrders,
  tableOrdersRef,
  persistTimersRef,
  mirrorPersistInflightRef,
  pendingTableOrderLinesRef,
  pullFromServer,
}: UseOhGreenKassaMirrorArgs): void {
  const cartRef = useRef(cart)
  cartRef.current = cart

  useEffect(() => {
    if (!enabled) return
    pullFromServer()
  }, [enabled, tenant, pullFromServer])

  useEffect(() => {
    if (!enabled) return
    const onPull = (event: Event) => {
      const detail = (event as CustomEvent<{ tenantSlug?: string }>).detail
      if (detail?.tenantSlug && detail.tenantSlug !== tenant) return
      pullFromServer()
    }
    window.addEventListener(OH_GREEN_MIRROR_PULL_EVENT, onPull)
    return () => window.removeEventListener(OH_GREEN_MIRROR_PULL_EVENT, onPull)
  }, [enabled, tenant, pullFromServer])

  useEffect(() => {
    if (!enabled) return
    let intervalId: ReturnType<typeof setInterval> | null = null

    const start = () => {
      if (typeof document === 'undefined') return
      if (document.visibilityState === 'hidden') return
      if (intervalId != null) return
      pullFromServer()
      intervalId = setInterval(pullFromServer, OH_GREEN_MIRROR_POLL_MS)
    }
    const stop = () => {
      if (intervalId == null) return
      clearInterval(intervalId)
      intervalId = null
    }
    const onVis = () => {
      if (document.visibilityState === 'hidden') stop()
      else start()
    }
    start()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      stop()
    }
  }, [enabled, pullFromServer])

  useEffect(() => {
    if (!enabled) return
    if (orderType !== 'DINE_IN') return
    const tbl = normalizeKassaTableNumber(tableNumber)
    if (!tbl) return

    const zone = dineInFloorZone
    const slotKey = tableOrderMapKey(zone, tbl)
    const parked = tableOrdersRef.current[slotKey] ?? []
    const merged = mergeCartLinesForTable(parked, cartRef.current)
    const hadLines = parked.length > 0 || cartRef.current.length > 0

    if (merged.length === 0) {
      if (!hadLines) return
      const pendingParked = pendingTableOrderLinesRef.current[slotKey]
      if (pendingParked && pendingParked.length > 0) return
      const timers = persistTimersRef.current
      const prevTimer = timers[slotKey]
      if (prevTimer) clearTimeout(prevTimer)
      timers[slotKey] = setTimeout(() => {
        delete timers[slotKey]
        mirrorPersistInflightRef.current.add(slotKey)
        void postOhGreenMirrorOpenTableDraft(tenant, zone, tbl, []).finally(() => {
          mirrorPersistInflightRef.current.delete(slotKey)
          pullFromServer()
        })
      }, OH_GREEN_MIRROR_PERSIST_DEBOUNCE_MS)
      return () => {
        if (timers[slotKey]) {
          clearTimeout(timers[slotKey])
          delete timers[slotKey]
        }
      }
    }

    const timers = persistTimersRef.current
    const prev = timers[slotKey]
    if (prev) clearTimeout(prev)

    timers[slotKey] = setTimeout(() => {
      delete timers[slotKey]
      mirrorPersistInflightRef.current.add(slotKey)
      void postOhGreenMirrorOpenTableDraft(tenant, zone, tbl, merged).finally(() => {
        mirrorPersistInflightRef.current.delete(slotKey)
        pullFromServer()
      })
    }, OH_GREEN_MIRROR_PERSIST_DEBOUNCE_MS)

    return () => {
      if (timers[slotKey]) {
        clearTimeout(timers[slotKey])
        delete timers[slotKey]
      }
    }
  }, [
    enabled,
    tenant,
    orderType,
    tableNumber,
    dineInFloorZone,
    cart,
    tableOrders,
    tableOrdersRef,
    persistTimersRef,
    mirrorPersistInflightRef,
    pendingTableOrderLinesRef,
    pullFromServer,
  ])
}