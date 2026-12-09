import type { SupabaseClient } from '@supabase/supabase-js'
import { normalizeFloorPlanZone, type FloorPlanZone } from '@/lib/kassa-floor-plan-zone'
import { kassaOhGreenMirrorSyncEnabled } from '@/lib/kassa-oh-green-multi-sync'
import {
  isKassaOpenTableDraftRow,
  kassaOpenTableDraftRowHasLines,
  type KassaOpenTableOrderRow,
} from '@/lib/kassa-open-table-draft-shared'

const OPEN_TABLE_SELECT =
  'table_number, items, floor_plan_zone, order_type, payment_status, status'

/** Alleen Oh Green API-read. */
export async function queryOhGreenOpenTableOrders(
  client: SupabaseClient,
  tenantSlug: string,
): Promise<KassaOpenTableOrderRow[]> {
  if (!kassaOhGreenMirrorSyncEnabled(tenantSlug)) {
    throw new Error('Alleen Oh Green')
  }
  const { data, error } = await client
    .from('orders')
    .select(OPEN_TABLE_SELECT)
    .eq('tenant_slug', tenantSlug)
    .eq('order_type', 'DINE_IN')
    .in('status', ['open', 'preparing'])
    .limit(250)
  if (error) throw new Error(error.message)
  return ((data ?? []) as KassaOpenTableOrderRow[]).filter(kassaOpenTableDraftRowHasLines)
}

async function deleteOpenTableDraftsForSlot(
  client: SupabaseClient,
  tenantSlug: string,
  zone: FloorPlanZone,
  tableNumber: string,
): Promise<void> {
  const tblNr = String(tableNumber).trim()
  const { data: rows, error: selErr } = await client
    .from('orders')
    .select('id, order_type, floor_plan_zone')
    .eq('tenant_slug', tenantSlug)
    .eq('table_number', tblNr)
    .in('status', ['open', 'preparing'])
    .limit(30)
  if (selErr) throw new Error(selErr.message)
  for (const row of rows ?? []) {
    if (String(row.order_type || '').toUpperCase() !== 'DINE_IN') continue
    if (normalizeFloorPlanZone(row.floor_plan_zone) !== zone) continue
    const { error } = await client
      .from('orders')
      .delete()
      .eq('id', row.id)
      .eq('tenant_slug', tenantSlug)
    if (error) throw new Error(error.message)
  }
}

export async function upsertOhGreenOpenTableDraftOrder(
  client: SupabaseClient,
  tenantSlug: string,
  zone: FloorPlanZone,
  tableNumber: string,
  items: unknown[],
  customerTableLabel: string,
): Promise<void> {
  if (!kassaOhGreenMirrorSyncEnabled(tenantSlug)) {
    throw new Error('Alleen Oh Green')
  }
  const tblNr = String(tableNumber).trim()
  const fpz = normalizeFloorPlanZone(zone)
  const lines = Array.isArray(items) ? items : []

  if (lines.length === 0) {
    await deleteOpenTableDraftsForSlot(client, tenantSlug, fpz, tblNr)
    return
  }

  const rowPayload = {
    tenant_slug: tenantSlug,
    order_number: 0,
    status: 'open' as const,
    payment_status: 'pending',
    order_type: 'DINE_IN',
    customer_name: customerTableLabel,
    customer_notes: customerTableLabel,
    table_number: tblNr,
    floor_plan_zone: fpz,
    subtotal: 0,
    tax: 0,
    total: 0,
    items: lines,
  }

  const { data: existing, error: findErr } = await client
    .from('orders')
    .select('id')
    .eq('tenant_slug', tenantSlug)
    .eq('table_number', tblNr)
    .eq('floor_plan_zone', fpz)
    .in('status', ['open', 'preparing'])
    .limit(5)
  if (findErr) throw new Error(findErr.message)

  const ids = (existing ?? []).map((r) => r.id).filter(Boolean)
  if (ids.length === 1) {
    const { error: upErr } = await client
      .from('orders')
      .update(rowPayload)
      .eq('id', ids[0])
      .eq('tenant_slug', tenantSlug)
    if (!upErr) return
  }

  await deleteOpenTableDraftsForSlot(client, tenantSlug, fpz, tblNr)
  const { error: insErr } = await client.from('orders').insert(rowPayload)
  if (insErr) throw new Error(insErr.message)
}

export function filterLegacyOpenTableDraftRows(rows: KassaOpenTableOrderRow[]): KassaOpenTableOrderRow[] {
  return rows.filter(isKassaOpenTableDraftRow)
}
