import type { KassaCartItem } from '@/lib/kassa-cart-types'

/** Tafel net afgerekend: server-pull mag mand niet terugzetten tot DB-wissen bevestigd is. */
export function isTableSlotOpenOrderSyncSuppressed(
  slotKey: string,
  suppressGenBySlot: Readonly<Record<string, number>>,
  ackGenBySlot: Readonly<Record<string, number>>,
): boolean {
  const suppress = suppressGenBySlot[slotKey] ?? 0
  const ack = ackGenBySlot[slotKey] ?? 0
  return suppress > ack
}

export function filterServerOpenTableSlotsAwaitingDbClear(
  fromServer: Record<string, KassaCartItem[]>,
  suppressGenBySlot: Readonly<Record<string, number>>,
  ackGenBySlot: Readonly<Record<string, number>>,
): Record<string, KassaCartItem[]> {
  const out: Record<string, KassaCartItem[]> = { ...fromServer }
  for (const key of Object.keys(out)) {
    if (isTableSlotOpenOrderSyncSuppressed(key, suppressGenBySlot, ackGenBySlot)) {
      delete out[key]
    }
  }
  return out
}

/**
 * Supabase is bron tussen kassa's. Alleen slots met lopende persist (timer of chain)
 * mogen tijdelijk lokaal boven de server snapshot blijven — geen eeuwig localStorage-spook.
 */
export function mergeOpenTableOrdersServerWithPendingLocal(
  prev: Record<string, KassaCartItem[]>,
  fromServer: Record<string, KassaCartItem[]>,
  pendingLocalSlotKeys: ReadonlySet<string>,
  pendingCommittedBySlot?: Readonly<Record<string, KassaCartItem[]>>,
): Record<string, KassaCartItem[]> {
  const merged: Record<string, KassaCartItem[]> = { ...fromServer }
  for (const k of pendingLocalSlotKeys) {
    const committed = pendingCommittedBySlot?.[k]
    const v = committed ?? prev[k]
    if ((v?.length ?? 0) > 0) {
      merged[k] = v
    }
  }
  return merged
}