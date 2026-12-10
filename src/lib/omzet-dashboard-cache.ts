import type { DashboardStats } from '@/lib/omzet-dashboard-types'

export type OmzetDashboardRecentOrder = {
  id: string
  order_number: string
  customer_name: string
  total: number
  status: string
  created_at: string
}

type OmzetDashboardCachePayload = {
  fiscalDay: string
  stats: DashboardStats
  recentOrders: OmzetDashboardRecentOrder[]
  fetchedAt: number
}

const TTL_MS = 2 * 60 * 1000

function cacheStorageKey(tenantSlug: string): string {
  return `vysion_omzet_dashboard_${tenantSlug}`
}

export function readOmzetDashboardCache(tenantSlug: string): OmzetDashboardCachePayload | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(cacheStorageKey(tenantSlug))
    if (!raw) return null
    const parsed = JSON.parse(raw) as OmzetDashboardCachePayload
    if (!parsed?.stats || !parsed.fiscalDay || !parsed.fetchedAt) return null
    if (Date.now() - parsed.fetchedAt > TTL_MS) return null
    return parsed
  } catch {
    return null
  }
}

export function writeOmzetDashboardCache(
  tenantSlug: string,
  payload: Omit<OmzetDashboardCachePayload, 'fetchedAt'>,
): void {
  if (typeof window === 'undefined') return
  try {
    const body: OmzetDashboardCachePayload = { ...payload, fetchedAt: Date.now() }
    sessionStorage.setItem(cacheStorageKey(tenantSlug), JSON.stringify(body))
  } catch {
    /* quota / private mode */
  }
}