import { supabase } from '@/lib/supabase'
import { adminDb } from '@/lib/admin-db-client'
import type { KassaCartItem as CartItem } from '@/lib/kassa-cart-types'
import {
  normalizeFloorPlanZone,
  tableOrderMapKey,
  type FloorPlanZone,
} from '@/lib/kassa-floor-plan-zone'

export type OpenTableOrderRow = {
  table_number: string | null
  items: unknown
  floor_plan_zone?: string | null
  order_type?: string | null
  status?: string | null
  payment_status?: string | null
}

export function stoolsFromFloorDecorPayload(data: unknown): { stoolNumber: string; segmentId: string }[] {
  const rawItems = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { items?: unknown }).items)
      ? ((data as { items: unknown[] }).items as unknown[])
      : []
  const list = rawItems as { id?: string; type?: string; stool1?: string; stool2?: string }[]
  const out: { stoolNumber: string; segmentId: string }[] = []
  for (const d of list) {
    if (d.type !== 'bar_segment') continue
    const sid = d.id || ''
    if (d.stool1) out.push({ stoolNumber: d.stool1, segmentId: sid })
    if (d.stool2) out.push({ stoolNumber: d.stool2, segmentId: sid })
  }
  return out
}

export async function clearStoolStatusOnFloorDecor(
  tenantSlug: string,
  zone: FloorPlanZone,
  slotNr: string,
): Promise<void> {
  const { data, error } = await supabase
    .from('floor_plan_decor')
    .select('data')
    .eq('tenant_slug', tenantSlug)
    .eq('plan_zone', zone)
    .maybeSingle()
  if (error || data?.data == null) return
  const raw = data.data
  let items: unknown[] = []
  let statuses: Record<string, string> = {}
  if (Array.isArray(raw)) {
    items = raw
  } else if (raw && typeof raw === 'object') {
    const o = raw as { items?: unknown[]; stool_statuses?: Record<string, string> }
    items = o.items ?? []
    statuses = { ...(o.stool_statuses ?? {}) }
  }
  if (!statuses[slotNr]) return
  delete statuses[slotNr]
  void adminDb.upsert(
    'floor_plan_decor',
    {
      tenant_slug: tenantSlug,
      plan_zone: zone,
      data: { items, stool_statuses: statuses },
    } as Record<string, unknown>,
    { tenantSlug: tenantSlug, onConflict: 'tenant_slug,plan_zone' },
  )
}

/** Open kassa-tafelorders: alleen rijen uit Supabase — geen merge met oude localStorage. */
export function buildOpenTableOrdersMapFromRows(
  data:
    | {
        table_number: string | null
        items: unknown
        floor_plan_zone?: string | null
        status?: string | null
        order_type?: string | null
        payment_status?: string | null
      }[]
    | null
    | undefined,
): Record<string, CartItem[]> {
  const out: Record<string, CartItem[]> = {}
  if (!data?.length) return out
  for (const row of data) {
    const tn = row.table_number
    const st = String(row.status || '').toLowerCase()
    const ot = String(row.order_type || '').toUpperCase()
    const ps = String(row.payment_status || '').toLowerCase()
    if (ot !== 'DINE_IN') continue
    if (!['open', 'preparing'].includes(st)) continue
    if (ps === 'paid') continue
    if (tn != null && String(tn).trim() !== '' && row.items != null) {
      const zone = normalizeFloorPlanZone(row.floor_plan_zone)
      out[tableOrderMapKey(zone, String(tn).trim())] = row.items as CartItem[]
    }
  }
  return out
}

export function isDineInOpenTableDraftRow(row: OpenTableOrderRow): boolean {
  if (String(row.order_type || '').toUpperCase() !== 'DINE_IN') return false
  if (row.table_number == null || String(row.table_number).trim() === '') return false
  const st = String(row.status || '').toLowerCase()
  if (!['open', 'preparing'].includes(st)) return false
  if (String(row.payment_status || '').toLowerCase() === 'paid') return false
  return true
}

/**
 * Open tafelmanden: lees via admin-proxy (service role), net als schrijven — alle kassa-pc's zien identieke data.
 * Anon-Supabase alleen als fallback (bv. demo zonder sessie).
 * `preparing`= keuken heeft "klaar" gezet op open mand; mand blijft zichtbaar tot afrekenen.
 */
export async function fetchOpenTableOrdersForTenant(tenantSlug: string): Promise<OpenTableOrderRow[] | null> {
  const adminRes = await adminDb.select<OpenTableOrderRow[]>('orders', {
    tenantSlug: tenantSlug,
    select: 'table_number, items, floor_plan_zone, order_type, payment_status, status',
    in: { status: ['open', 'preparing'] },
    limit: 500,
  })
  if (adminRes.ok && Array.isArray(adminRes.data)) {
    return adminRes.data.filter(isDineInOpenTableDraftRow)
  }
  if (!adminRes.ok && adminRes.error) {
    console.warn('[kassa] open orders admin read failed:', adminRes.error)
  }
  const { data, error } = await supabase
    .from('orders')
    .select('table_number, items, floor_plan_zone, order_type, payment_status, status')
    .eq('tenant_slug', tenantSlug)
    .in('status', ['open', 'preparing'])
    .limit(500)
  if (error) {
    console.warn('[kassa] open orders anon read failed:', error.message)
    return null
  }
  return ((data ?? []) as OpenTableOrderRow[]).filter(isDineInOpenTableDraftRow)
}

/** Zelfde OSK-sync als productmodal — controlled veld luistert op programmatic event. */
