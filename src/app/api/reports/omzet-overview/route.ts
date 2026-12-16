import { NextRequest, NextResponse } from 'next/server'
import { fetchAllOrdersInCreatedAtRange } from '@/lib/admin-api-order-operations'
import { OMZET_OVERVIEW_ORDER_COLS } from '@/lib/omzet-payments-table'
import { getServerSupabaseClient } from '@/lib/supabase-server'
import { verifyTenantOrSuperAdmin } from '@/lib/verify-tenant-access'

export const runtime = 'nodejs'
export const maxDuration = 60

/** Bonnen voor omzet-dashboard / verkooprapport maand — parallelle paginatie server-side. */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams
  const tenantSlug = sp.get('tenantSlug')?.trim() || ''
  const startUTC = sp.get('startUTC')?.trim() || ''
  const endUTC = sp.get('endUTC')?.trim() || ''

  if (!tenantSlug || !startUTC || !endUTC) {
    return NextResponse.json({ error: 'Ongeldige parameters.' }, { status: 400 })
  }
  if (startUTC > endUTC) {
    return NextResponse.json({ error: 'Ongeldig datumbereik.' }, { status: 400 })
  }

  const access = await verifyTenantOrSuperAdmin(request, tenantSlug)
  if (!access.authorized) {
    return NextResponse.json({ error: access.error || 'Niet geautoriseerd' }, { status: 403 })
  }

  const client = getServerSupabaseClient()
  if (!client) {
    return NextResponse.json({ error: 'Database niet beschikbaar' }, { status: 503 })
  }

  const orders = await fetchAllOrdersInCreatedAtRange(
    client,
    tenantSlug,
    startUTC,
    endUTC,
    OMZET_OVERVIEW_ORDER_COLS,
    { concurrentPages: 5 },
  )

  return NextResponse.json({ orders })
}