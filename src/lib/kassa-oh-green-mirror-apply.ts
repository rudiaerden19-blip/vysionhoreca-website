import { tableOrderMapKey } from '@/lib/kassa-floor-plan-zone'
import type { FloorPlanZone } from '@/lib/kassa-floor-plan-zone'
import { normalizeKassaTableNumber } from '@/lib/kassa-table-park-flow'
import type { KassaRegisterOrderType } from '@/lib/kassa-cart-types'

export function ohGreenMirrorActiveTableSlotKey(
  orderType: KassaRegisterOrderType,
  tableNumber: string,
  zone: FloorPlanZone,
): string | null {
  if (orderType !== 'DINE_IN') return null
  const tbl = normalizeKassaTableNumber(tableNumber)
  if (!tbl) return null
  return tableOrderMapKey(zone, tbl)
}

/** Slots met lopende Oh Green-write (timer/HTTP) — server-pull mag mand daar niet overschrijven. */
export function ohGreenMirrorPendingWriteSlotKeys(
  persistTimers: Readonly<Record<string, unknown>>,
  mirrorPersistInflight: ReadonlySet<string>,
  openOrderPersistInflight: ReadonlySet<string>,
): Set<string> {
  return new Set<string>([
    ...Object.keys(persistTimers),
    ...mirrorPersistInflight,
    ...openOrderPersistInflight,
  ])
}

/** Na server-pull: kar leeg als DB de volledige mand heeft (geen open write op deze tafel). */
export function ohGreenMirrorShouldResetCartAfterPull(
  activeSlotKey: string | null,
  pendingWriteSlots: ReadonlySet<string>,
): boolean {
  if (!activeSlotKey) return false
  return !pendingWriteSlots.has(activeSlotKey)
}