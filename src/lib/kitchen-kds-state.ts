import { supabase } from '@/lib/supabase'

export type KitchenKdsState = {
  started: boolean
  madeLineKeys: string[]
}

const EMPTY_KITCHEN_KDS_STATE: KitchenKdsState = {
  started: false,
  madeLineKeys: [],
}

const MADE_LINE_KEY_RE = /^i:\d+$/

export function parseKitchenKdsState(raw: unknown): KitchenKdsState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...EMPTY_KITCHEN_KDS_STATE }
  const o = raw as Record<string, unknown>
  const madeLineKeys = Array.isArray(o.madeLineKeys)
    ? o.madeLineKeys.filter((k): k is string => typeof k === 'string' && MADE_LINE_KEY_RE.test(k))
    : []
  return {
    started: o.started === true,
    madeLineKeys,
  }
}

export type OrderWithKitchenKdsState = {
  id: string
  kitchen_kds_state?: unknown
}

export function kitchenKdsUiMapsFromOrders<T extends OrderWithKitchenKdsState>(
  orders: readonly T[],
): {
  madeByOrder: Record<string, string[]>
  startedOrderIds: Set<string>
} {
  const madeByOrder: Record<string, string[]> = {}
  const startedOrderIds = new Set<string>()
  for (const o of orders) {
    const st = parseKitchenKdsState(o.kitchen_kds_state)
    if (st.started) startedOrderIds.add(o.id)
    if (st.madeLineKeys.length) madeByOrder[o.id] = st.madeLineKeys
  }
  return { madeByOrder, startedOrderIds }
}

export async function persistKitchenKdsState(
  tenantSlug: string,
  orderId: string,
  state: KitchenKdsState,
): Promise<boolean> {
  if (!supabase) {
    console.error('[kitchen-kds-state] Supabase not configured')
    return false
  }
  const payload = {
    started: state.started,
    madeLineKeys: state.madeLineKeys,
  }
  const { data, error } = await supabase
    .from('orders')
    .update({ kitchen_kds_state: payload })
    .eq('id', orderId)
    .eq('tenant_slug', tenantSlug)
    .select('id')

  if (error) {
    console.error('[kitchen-kds-state] update failed:', error.message)
    return false
  }
  if (!data?.length) {
    console.warn('[kitchen-kds-state] geen rij bijgewerkt')
    return false
  }
  return true
}