import { normalizeFloorPlanZone, tableOrderMapKey, type FloorPlanZone } from '@/lib/kassa-floor-plan-zone'

export type KassaOpenTableOrderRow = {
  table_number: string | null
  items: unknown
  floor_plan_zone?: string | null
  order_type?: string | null
  status?: string | null
  payment_status?: string | null
}

export function isKassaOpenTableDraftRow(row: KassaOpenTableOrderRow): boolean {
  if (String(row.order_type || '').toUpperCase() !== 'DINE_IN') return false
  if (row.table_number == null || String(row.table_number).trim() === '') return false
  const st = String(row.status || '').toLowerCase()
  if (!['open', 'preparing'].includes(st)) return false
  if (String(row.payment_status || '').toLowerCase() === 'paid') return false
  return true
}

export function kassaOpenTableDraftRowHasLines(row: KassaOpenTableOrderRow): boolean {
  if (!isKassaOpenTableDraftRow(row)) return false
  const lines = row.items
  return Array.isArray(lines) && lines.length > 0
}

export function buildKassaOpenTableOrdersMapFromRows(
  tenantSlug: string,
  data: KassaOpenTableOrderRow[] | null | undefined,
  opts?: { ohGreenMirror?: boolean },
): Record<string, unknown[]> {
  const ohGreen = opts?.ohGreenMirror === true
  const out: Record<string, unknown[]> = {}
  if (!data?.length) return out
  for (const row of data) {
    if (!isKassaOpenTableDraftRow(row)) continue
    const tn = row.table_number
    if (tn == null || String(tn).trim() === '') continue
    const lines = row.items
    if (!Array.isArray(lines)) continue
    if (ohGreen && lines.length === 0) continue
    const zone = normalizeFloorPlanZone(row.floor_plan_zone) as FloorPlanZone
    out[tableOrderMapKey(zone, String(tn).trim())] = lines
  }
  void tenantSlug
  return out
}