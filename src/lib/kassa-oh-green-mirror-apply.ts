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

/** Andere terminal wijzigde actieve tafel — karronde leeg, mand in tableOrders. */
export function ohGreenMirrorShouldResetCartForActiveSlot(
  activeSlotKey: string | null,
  pendingLocalSlotKeys: ReadonlySet<string>,
  slotKey: string,
): boolean {
  if (!activeSlotKey || activeSlotKey !== slotKey) return false
  return !pendingLocalSlotKeys.has(slotKey)
}