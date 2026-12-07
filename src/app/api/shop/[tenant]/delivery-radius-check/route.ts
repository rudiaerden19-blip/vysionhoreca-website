import { NextRequest, NextResponse } from 'next/server'
import { getServerSupabaseClient } from '@/lib/supabase-server'
import { checkDeliveryRadiusForTenant } from '@/lib/delivery-radius-check'

export const dynamic = 'force-dynamic'

type RouteContext = { params: { tenant: string } }

export async function POST(request: NextRequest, context: RouteContext) {
  const tenantSlug = context.params.tenant?.trim()
  if (!tenantSlug) {
    return NextResponse.json({ error: 'tenant required' }, { status: 400 })
  }

  let body: {
    order_type?: 'pickup' | 'delivery'
    address?: string
    postal_code?: string
    city?: string
  }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ error: 'invalid body' }, { status: 400 })
  }

  const supabase = getServerSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'server_config' }, { status: 500 })
  }

  const orderType = body.order_type === 'delivery' ? 'delivery' : 'pickup'
  const result = await checkDeliveryRadiusForTenant(supabase, tenantSlug, orderType, {
    address: (body.address ?? '').trim(),
    postal_code: (body.postal_code ?? '').trim(),
    city: (body.city ?? '').trim(),
  })

  return NextResponse.json({
    allowed: result.allowed,
    reason: result.reason,
    distanceKm: result.distanceKm,
    maxRadiusKm: result.maxRadiusKm,
  })
}