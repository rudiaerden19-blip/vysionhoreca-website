import type { SupabaseClient } from '@supabase/supabase-js'
import {
  forEachOrdersInCreatedAtRange,
  type ForEachOrdersInCreatedAtRangeOptions,
} from '@/lib/admin-api-order-operations'
import type { Order } from '@/lib/admin-api-order-helpers'
import { hydrateOrderItemsField } from '@/lib/order-items-json'

const SLIM_PAGE_SIZE = 1000
const SLIM_MAX_OFFSET_PAGES = 500

const FALLBACK_ORDER_COLUMNS =
  'id, total, order_type, status, payment_status, payment_method, payment_split_cash, payment_split_card, items, created_at, kassa_staff_id'

type SlimRpcRow =
  | { row?: Record<string, unknown>; order_row?: Record<string, unknown> }
  | Record<string, unknown>

function slimRowToOrder(raw: SlimRpcRow): Order {
  if (raw && typeof raw === 'object') {
    const nested =
      'order_row' in raw && raw.order_row && typeof raw.order_row === 'object'
        ? raw.order_row
        : 'row' in raw && raw.row && typeof raw.row === 'object'
          ? raw.row
          : null
    if (nested) return nested as unknown as Order
  }
  return raw as unknown as Order
}

async function fetchSlimOrdersPage(
  client: SupabaseClient,
  tenantSlug: string,
  startUTC: string,
  endUTC: string,
  offset: number,
): Promise<Record<string, unknown>[]> {
  const { data, error } = await client.rpc('sales_report_orders_slim_page', {
    p_tenant_slug: tenantSlug,
    p_start: startUTC,
    p_end: endUTC,
    p_limit: SLIM_PAGE_SIZE,
    p_offset: offset,
  })
  if (error) throw error
  const rows = (data ?? []) as SlimRpcRow[]
  return rows.map((r) => slimRowToOrder(r) as unknown as Record<string, unknown>)
}

let slimRpcKnown: boolean | null = null

async function slimSalesReportRpcReady(client: SupabaseClient): Promise<boolean> {
  if (slimRpcKnown != null) return slimRpcKnown
  const { error } = await client.rpc('sales_report_orders_slim_page', {
    p_tenant_slug: '__sales_report_probe__',
    p_start: '1970-01-01T00:00:00Z',
    p_end: '1970-01-01T00:00:01Z',
    p_limit: 1,
    p_offset: 0,
  })
  if (!error) {
    slimRpcKnown = true
    return true
  }
  const msg = error.message?.toLowerCase() ?? ''
  if (msg.includes('does not exist') || msg.includes('could not find the function')) {
    slimRpcKnown = false
    return false
  }
  slimRpcKnown = true
  return true
}

async function forEachSlimOrdersPages(
  client: SupabaseClient,
  tenantSlug: string,
  startUTC: string,
  endUTC: string,
  onPage: (chunk: Record<string, unknown>[]) => void | Promise<void>,
  concurrentPages: number,
): Promise<void> {
  let rangeOffset = 0
  for (let wave = 0; wave < SLIM_MAX_OFFSET_PAGES; wave += concurrentPages) {
    const offsets = Array.from(
      { length: concurrentPages },
      (_, i) => rangeOffset + i * SLIM_PAGE_SIZE,
    )
    const pages = await Promise.all(
      offsets.map((off) => fetchSlimOrdersPage(client, tenantSlug, startUTC, endUTC, off)),
    )

    let sawData = false
    for (const chunk of pages) {
      if (chunk.length === 0) continue
      sawData = true
      await onPage(chunk)
    }
    if (!sawData) break

    const last = pages[pages.length - 1]
    if (!last || last.length < SLIM_PAGE_SIZE) break
    rangeOffset += concurrentPages * SLIM_PAGE_SIZE
  }
}

function emitSalesReportOrders(
  chunk: Record<string, unknown>[],
  onOrder: (order: Order) => void,
): void {
  for (const raw of chunk) {
    hydrateOrderItemsField(raw)
    onOrder(raw as unknown as Order)
  }
}

/** Bonnen voor verkooprapport: slim RPC (genormaliseerde items in DB) + canonieke TS-parse. */
export async function forEachSalesReportOrders(
  client: SupabaseClient,
  tenantSlug: string,
  startUTC: string,
  endUTC: string,
  onOrder: (order: Order) => void,
  options?: ForEachOrdersInCreatedAtRangeOptions,
): Promise<void> {
  const concurrent = options?.concurrentPages ?? 1
  const onPage = (chunk: Record<string, unknown>[]) => {
    emitSalesReportOrders(chunk, onOrder)
  }

  const useSlim = await slimSalesReportRpcReady(client)
  if (useSlim) {
    try {
      await forEachSlimOrdersPages(
        client,
        tenantSlug,
        startUTC,
        endUTC,
        onPage,
        Math.max(1, concurrent),
      )
      return
    } catch (e) {
      console.error('sales_report_orders_slim_page fallback:', e)
    }
  }

  await forEachOrdersInCreatedAtRange(
    client,
    tenantSlug,
    startUTC,
    endUTC,
    FALLBACK_ORDER_COLUMNS,
    onPage,
    options,
  )
}