import { NextRequest, NextResponse } from 'next/server'
import { getServerSupabaseClient } from '@/lib/supabase-server'
import { verifyTenantOrSuperAdmin } from '@/lib/verify-tenant-access'
import { normalizeFloorPlanZone, type FloorPlanZone } from '@/lib/kassa-floor-plan-zone'
import { kassaOhGreenMirrorSyncEnabled } from '@/lib/kassa-oh-green-multi-sync'
import { upsertOhGreenOpenTableDraftOrder } from '@/lib/kassa-open-table-orders-server'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  let body: {
    tenant_slug?: string
    floor_plan_zone?: string
    table_number?: string
    items?: unknown
  }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ error: 'Ongeldige JSON' }, { status: 400 })
  }

  const tenantSlug = body.tenant_slug?.trim() || ''
  if (!tenantSlug) {
    return NextResponse.json({ error: 'tenant_slug ontbreekt' }, { status: 400 })
  }
  if (!kassaOhGreenMirrorSyncEnabled(tenantSlug)) {
    return NextResponse.json({ error: 'Niet beschikbaar voor deze zaak' }, { status: 403 })
  }

  const access = await verifyTenantOrSuperAdmin(request, tenantSlug)
  if (!access.authorized) {
    return NextResponse.json({ error: access.error || 'Niet geautoriseerd' }, { status: 403 })
  }

  const tblNr = body.table_number != null ? String(body.table_number).trim() : ''
  if (!tblNr) {
    return NextResponse.json({ error: 'table_number ontbreekt' }, { status: 400 })
  }

  const zone = normalizeFloorPlanZone(body.floor_plan_zone) as FloorPlanZone
  const items = Array.isArray(body.items) ? body.items : []

  const supabase = getServerSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Database niet beschikbaar' }, { status: 503 })
  }

  try {
    await upsertOhGreenOpenTableDraftOrder(
      supabase,
      tenantSlug,
      zone,
      tblNr,
      items,
      `Tafel ${tblNr}`,
    )
    return NextResponse.json({ ok: true }, { status: 200, headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}