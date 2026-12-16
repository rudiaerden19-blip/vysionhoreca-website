import { authFetch } from '@/lib/auth-headers'
import type { ForEachOrdersInCreatedAtRangeOptions } from '@/lib/admin-api-order-operations'

const inflight = new Map<string, Promise<Record<string, unknown>[]>>()

function cacheKey(tenantSlug: string, startUTC: string, endUTC: string): string {
  return `${tenantSlug}\0${startUTC}\0${endUTC}`
}

/** Client: één API-call (60s), server: Supabase direct. Dedupe gelijktijdige requests. */
export async function fetchOmzetOverviewOrders(
  tenantSlug: string,
  startUTC: string,
  endUTC: string,
  options?: ForEachOrdersInCreatedAtRangeOptions,
): Promise<Record<string, unknown>[]> {
  if (typeof window === 'undefined') {
    const { fetchAllTenantOrdersInCreatedAtRange } = await import('@/lib/admin-api-order-operations')
    const { OMZET_OVERVIEW_ORDER_COLS } = await import('@/lib/omzet-payments-table')
    return fetchAllTenantOrdersInCreatedAtRange(
      tenantSlug,
      startUTC,
      endUTC,
      OMZET_OVERVIEW_ORDER_COLS,
      options,
    )
  }

  const key = cacheKey(tenantSlug, startUTC, endUTC)
  const existing = inflight.get(key)
  if (existing) return existing

  const ac = new AbortController()
  const timeout = setTimeout(() => ac.abort(), 55_000)

  const p = (async () => {
    const qs = new URLSearchParams({ tenantSlug, startUTC, endUTC })
    const res = await authFetch(`/api/reports/omzet-overview?${qs.toString()}`, {
      signal: ac.signal,
    })
    const json = (await res.json()) as { orders?: Record<string, unknown>[]; error?: string }
    if (!res.ok) {
      throw new Error(json.error || 'Kon omzetgegevens niet laden')
    }
    return json.orders ?? []
  })().finally(() => {
    clearTimeout(timeout)
    inflight.delete(key)
  })

  inflight.set(key, p)
  return p
}