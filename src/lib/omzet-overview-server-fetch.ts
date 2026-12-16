import type { SupabaseClient } from '@supabase/supabase-js'
import {
  forEachOrdersInCreatedAtRange,
  type ForEachOrdersInCreatedAtRangeOptions,
} from '@/lib/admin-api-order-operations'
import { OMZET_OVERVIEW_ORDER_COLS } from '@/lib/omzet-payments-table'

const PAGE_SIZE = 1000
const MAX_OFFSET_PAGES = 500

let omzetPageRpcKnown: boolean | null = null

async function omzetOrdersPageRpcReady(client: SupabaseClient): Promise<boolean> {
  if (omzetPageRpcKnown != null) return omzetPageRpcKnown
  const { error } = await client.rpc('sales_report_omzet_orders_page', {
    p_tenant_slug: '__probe__',
    p_start: '1970-01-01T00:00:00Z',
    p_end: '1970-01-01T00:00:01Z',
    p_limit: 1,
    p_offset: 0,
  })
  if (!error) {
    omzetPageRpcKnown = true
    return true
  }
  const msg = error.message?.toLowerCase() ?? ''
  if (msg.includes('does not exist') || msg.includes('could not find')) {
    omzetPageRpcKnown = false
    return false
  }
  omzetPageRpcKnown = true
  return true
}

async function fetchOmzetPage(
  client: SupabaseClient,
  tenantSlug: string,
  startUTC: string,
  endUTC: string,
  offset: number,
): Promise<Record<string, unknown>[]> {
  const { data, error } = await client.rpc('sales_report_omzet_orders_page', {
    p_tenant_slug: tenantSlug,
    p_start: startUTC,
    p_end: endUTC,
    p_limit: PAGE_SIZE,
    p_offset: offset,
  })
  if (error) throw error
  return (data ?? []) as Record<string, unknown>[]
}

async function forEachOmzetRpcPages(
  client: SupabaseClient,
  tenantSlug: string,
  startUTC: string,
  endUTC: string,
  onPage: (chunk: Record<string, unknown>[]) => void | Promise<void>,
  concurrentPages: number,
): Promise<void> {
  let rangeOffset = 0
  for (let wave = 0; wave < MAX_OFFSET_PAGES; wave += concurrentPages) {
    const offsets = Array.from(
      { length: concurrentPages },
      (_, i) => rangeOffset + i * PAGE_SIZE,
    )
    const pages = await Promise.all(
      offsets.map((off) => fetchOmzetPage(client, tenantSlug, startUTC, endUTC, off)),
    )
    let sawData = false
    for (const chunk of pages) {
      if (chunk.length === 0) continue
      sawData = true
      await onPage(chunk)
    }
    if (!sawData) break
    const last = pages[pages.length - 1]
    if (!last || last.length < PAGE_SIZE) break
    rangeOffset += concurrentPages * PAGE_SIZE
  }
}

/** Server: pagina’s verwerken zonder alle bonnen in één array (geheugen + latency). */
export async function streamOmzetOverviewOrdersServer(
  client: SupabaseClient,
  tenantSlug: string,
  startUTC: string,
  endUTC: string,
  onPage: (chunk: Record<string, unknown>[]) => void | Promise<void>,
  options?: ForEachOrdersInCreatedAtRangeOptions,
): Promise<void> {
  const concurrent = Math.max(1, Math.min(8, options?.concurrentPages ?? 8))
  if (await omzetOrdersPageRpcReady(client)) {
    try {
      await forEachOmzetRpcPages(client, tenantSlug, startUTC, endUTC, onPage, concurrent)
      return
    } catch (e) {
      console.error('sales_report_omzet_orders_page stream fallback:', e)
    }
  }
  await forEachOrdersInCreatedAtRange(
    client,
    tenantSlug,
    startUTC,
    endUTC,
    OMZET_OVERVIEW_ORDER_COLS,
    onPage,
    { concurrentPages: concurrent },
  )
}

/** Server: compacte omzet-bonnen (geen items-json), RPC indien gemigreerd. */
export async function fetchOmzetOverviewOrdersServer(
  client: SupabaseClient,
  tenantSlug: string,
  startUTC: string,
  endUTC: string,
  options?: ForEachOrdersInCreatedAtRangeOptions,
): Promise<Record<string, unknown>[]> {
  const concurrent = Math.max(1, Math.min(8, options?.concurrentPages ?? 8))
  const all: Record<string, unknown>[] = []

  if (await omzetOrdersPageRpcReady(client)) {
    try {
      await forEachOmzetRpcPages(client, tenantSlug, startUTC, endUTC, (chunk) => {
        all.push(...chunk)
      }, concurrent)
      return all
    } catch (e) {
      console.error('sales_report_omzet_orders_page fallback:', e)
    }
  }

  await forEachOrdersInCreatedAtRange(
    client,
    tenantSlug,
    startUTC,
    endUTC,
    OMZET_OVERVIEW_ORDER_COLS,
    (chunk) => {
      all.push(...chunk)
    },
    { concurrentPages: concurrent },
  )
  return all
}