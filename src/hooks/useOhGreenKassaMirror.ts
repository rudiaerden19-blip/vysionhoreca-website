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
  OH_GREEN_MIRROR_PULL_EVENT,
} from '@/lib/kassa-oh-green-multi-sync'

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
  pendingTableOrderLinesRef: React.MutableRefObject<Record<string, KassaCartItem[]>>
  persistOpenTableDraft: (
    zone: FloorPlanZone,
    tblNr: string,
    items: KassaCartItem[],
  ) => Promise<void>
  pullFromServer: () => void
}

/** Oh Green: debounced open-tafel persist via adminDb (geen mirror-API, geen poll na write). */
export function useOhGreenKassaMirror({
  enabled,
  tenant,
  orderType,
  tableNumber,
  dineInFloorZone,
  cart,
  tableOrdersRef,
  persistTimersRef,
  pendingTableOrderLinesRef,
  persistOpenTableDraft,
  pullFromServer,
}: UseOhGreenKassaMirrorArgs): void {
  const cartRef = useRef(cart)
  cartRef.current = cart
  const persistDraftRef = useRef(persistOpenTableDraft)
  persistDraftRef.current = persistOpenTableDraft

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
        pendingTableOrderLinesRef.current[slotKey] = []
        void persistDraftRef.current(zone, tbl, [])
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
      pendingTableOrderLinesRef.current[slotKey] = merged
      void persistDraftRef.current(zone, tbl, merged)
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
    tableOrdersRef,
    persistTimersRef,
    pendingTableOrderLinesRef,
  ])
}