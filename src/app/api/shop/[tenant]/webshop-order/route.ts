import { NextRequest, NextResponse } from 'next/server'
import { getServerSupabaseClient } from '@/lib/supabase-server'
import { checkDeliveryRadiusForTenant } from '@/lib/delivery-radius-check'
import { tenantSlugQueryVariants } from '@/lib/tenant-slug-variants'
import { isValidScheduledTimeHm } from '@/lib/format-order-schedule'

export const dynamic = 'force-dynamic'

type RouteContext = { params: { tenant: string } }

type WebshopOrderBody = {
  customer_name?: string
  customer_email?: string
  customer_phone?: string
  customer_address?: string | null
  customer_notes?: string | null
  order_type?: 'pickup' | 'delivery'
  scheduled_date?: string | null
  scheduled_time?: string | null
  items?: Array<{
    product_id: string
    name: string
    quantity: number
    price: number
    options?: { name: string; price: number }[]
    notes?: string
    total_price: number
  }>
  subtotal?: number
  delivery_fee?: number
  discount_amount?: number
  discount_code?: string | null
  tax?: number
  total?: number
  payment_method?: 'cash' | 'online'
  payment_status?: string
  status?: string
  delivery_address?: {
    address: string
    postal_code: string
    city: string
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  const tenantSlug = context.params.tenant?.trim()
  if (!tenantSlug) {
    return NextResponse.json({ error: 'tenant required' }, { status: 400 })
  }

  const supabase = getServerSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'server_config' }, { status: 500 })
  }

  let body: WebshopOrderBody
  try {
    body = (await request.json()) as WebshopOrderBody
  } catch {
    return NextResponse.json({ error: 'invalid_body' }, { status: 400 })
  }

  const orderType = body.order_type === 'delivery' ? 'delivery' : 'pickup'
  const items = Array.isArray(body.items) ? body.items : []
  if (items.length === 0) {
    return NextResponse.json({ error: 'empty_cart' }, { status: 400 })
  }

  const customerName = (body.customer_name ?? '').trim()
  const customerEmail = (body.customer_email ?? '').trim()
  const customerPhone = (body.customer_phone ?? '').trim()
  if (!customerName || !customerPhone || !customerEmail.includes('@')) {
    return NextResponse.json({ error: 'customer_invalid' }, { status: 400 })
  }

  const scheduledDate = (body.scheduled_date ?? '').trim()
  const scheduledTime = (body.scheduled_time ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate) || !isValidScheduledTimeHm(scheduledTime)) {
    return NextResponse.json({ error: 'schedule_invalid' }, { status: 400 })
  }

  const slugVariants = tenantSlugQueryVariants(tenantSlug)
  let deliveryRow: {
    delivery_enabled?: boolean
    min_order_amount?: number
    delivery_fee?: number
  } | null = null
  for (const slug of slugVariants) {
    const { data } = await supabase
      .from('delivery_settings')
      .select('delivery_enabled, min_order_amount, delivery_fee')
      .eq('tenant_slug', slug)
      .maybeSingle()
    if (data) {
      deliveryRow = data
      break
    }
  }

  if (orderType === 'delivery') {
    if (!deliveryRow?.delivery_enabled) {
      return NextResponse.json({ error: 'delivery_disabled' }, { status: 400 })
    }
    const subtotal = Number(body.subtotal) || 0
    const minOrder = Number(deliveryRow.min_order_amount) || 0
    if (minOrder > 0 && subtotal < minOrder) {
      return NextResponse.json({ error: 'min_order_not_met', minOrder }, { status: 400 })
    }

    const addr = body.delivery_address
    const radius = await checkDeliveryRadiusForTenant(supabase, tenantSlug, 'delivery', {
      address: (addr?.address ?? '').trim(),
      postal_code: (addr?.postal_code ?? '').trim(),
      city: (addr?.city ?? '').trim(),
    })
    if (!radius.allowed) {
      return NextResponse.json(
        {
          error: 'delivery_radius',
          reason: radius.reason,
          distanceKm: radius.distanceKm,
          maxRadiusKm: radius.maxRadiusKm,
        },
        { status: 400 },
      )
    }
  }

  const paymentMethod = body.payment_method === 'online' ? 'online' : 'cash'
  const status = body.status ?? (paymentMethod === 'cash' ? 'new' : 'awaiting_payment')

  const { data: order, error: orderError } = await supabase
    .from('orders')
    .insert({
      tenant_slug: tenantSlug,
      order_number: 0,
      customer_name: customerName,
      customer_email: customerEmail,
      customer_phone: customerPhone,
      customer_address: body.customer_address ?? null,
      customer_notes: body.customer_notes ?? null,
      order_type: orderType,
      scheduled_date: scheduledDate,
      scheduled_time: scheduledTime,
      status,
      items,
      subtotal: Number(body.subtotal) || 0,
      delivery_fee: orderType === 'delivery' ? Number(body.delivery_fee) || 0 : 0,
      discount_amount: Number(body.discount_amount) > 0 ? Number(body.discount_amount) : 0,
      discount_code: body.discount_code ?? null,
      tax: Number(body.tax) || 0,
      total: Number(body.total) || 0,
      payment_method: paymentMethod,
      payment_status: body.payment_status ?? 'pending',
    })
    .select()
    .single()

  if (orderError) {
    console.error('[webshop-order]', tenantSlug, orderError.message)
    return NextResponse.json({ error: 'order_insert_failed' }, { status: 500 })
  }

  return NextResponse.json({ order })
}