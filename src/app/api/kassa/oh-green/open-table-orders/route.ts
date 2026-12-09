import { NextRequest, NextResponse } from 'next/server'
import { getServerSupabaseClient } from '@/lib/supabase-server'
import { verifyTenantOrSuperAdmin } from '@/lib/verify-tenant-access'
import { kassaOhGreenMirrorSyncEnabled } from '@/lib/kassa-oh-green-multi-sync'
import { queryOhGreenOpenTableOrders } from '@/lib/kassa-open-table-orders-server'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const tenantSlug =
    request.nextUrl.searchParams.get('tenant_slug')?.trim() ||
    request.nextUrl.searchParams.get('tenant')?.trim() ||
    ''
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

  const supabase = getServerSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Database niet beschikbaar' }, { status: 503 })
  }

  try {
    const rows = await queryOhGreenOpenTableOrders(supabase, tenantSlug)
    return NextResponse.json(
      { ok: true, rows },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } },
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}