import { authFetch } from '@/lib/auth-headers'
import type { FloorPlanZone } from '@/lib/kassa-floor-plan-zone'
import {
  dispatchOhGreenMirrorPull,
  kassaOhGreenMirrorSyncEnabled,
} from '@/lib/kassa-oh-green-multi-sync'
import type { KassaOpenTableOrderRow } from '@/lib/kassa-open-table-draft-shared'

export async function fetchOhGreenMirrorOpenTableOrders(
  tenantSlug: string,
): Promise<KassaOpenTableOrderRow[] | null> {
  if (!kassaOhGreenMirrorSyncEnabled(tenantSlug)) return null
  try {
    const res = await authFetch(
      `/api/kassa/oh-green/open-table-orders?tenant_slug=${encodeURIComponent(tenantSlug)}`,
      { cache: 'no-store' },
    )
    if (!res.ok) return null
    const json = (await res.json()) as { rows?: KassaOpenTableOrderRow[] }
    return Array.isArray(json.rows) ? json.rows : []
  } catch {
    return null
  }
}

export async function postOhGreenMirrorOpenTableDraft(
  tenantSlug: string,
  zone: FloorPlanZone,
  tableNumber: string,
  items: unknown[],
): Promise<boolean> {
  if (!kassaOhGreenMirrorSyncEnabled(tenantSlug)) return false
  try {
    const res = await authFetch('/api/kassa/oh-green/open-table-draft', {
      method: 'POST',
      body: JSON.stringify({
        tenant_slug: tenantSlug,
        floor_plan_zone: zone,
        table_number: String(tableNumber).trim(),
        items,
      }),
    })
    if (!res.ok) {
      const json = (await res.json().catch(() => null)) as { error?: string } | null
      console.warn('[oh-green-mirror] draft write failed:', json?.error || res.status)
      return false
    }
    dispatchOhGreenMirrorPull(tenantSlug)
    return true
  } catch (err) {
    console.warn('[oh-green-mirror] draft write error:', err)
    return false
  }
}