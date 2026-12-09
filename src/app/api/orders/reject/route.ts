import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { verifyTenantOrSuperAdmin } from '@/lib/verify-tenant-access'
import { sendCustomerRejectionEmail } from '@/lib/customer-rejection-email'
import { logger } from '@/lib/logger'
import { trackError } from '@/lib/monitoring'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(request: NextRequest) {
  const requestId = crypto.randomUUID()
  let tenantSlugLog: string | undefined

  try {
    const body = await request.json()
    logger.info('Order reject API request', { requestId, orderId: body?.orderId, tenantSlug: body?.tenantSlug })

    const { orderId, tenantSlug, rejectionReason, rejectionNotes } = body
    tenantSlugLog = tenantSlug

    if (!orderId || !tenantSlug || !rejectionReason) {
      return NextResponse.json({ error: 'Missing required fields'}, { status: 400 })
    }

    const access = await verifyTenantOrSuperAdmin(request, tenantSlug)
    if (!access.authorized) {
      return NextResponse.json({ error: access.error || 'Forbidden'}, { status: 403 })
    }

    const { data: order, error: orderError } = await supabaseAdmin
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .single()

    if (orderError || !order) {
      logger.warn('Order reject: order not found', { requestId, orderId, error: orderError?.message })
      return NextResponse.json({ error: 'Order not found'}, { status: 404 })
    }

    const norm = (s: string) => (s || '').replace(/-/g, '').toLowerCase()
    if (norm(order.tenant_slug) !== norm(tenantSlug)) {
      return NextResponse.json({ error: 'Forbidden'}, { status: 403 })
    }

    const { error: updateError } = await supabaseAdmin
      .from('orders')
      .update({
        status: 'rejected',
        rejection_reason: rejectionReason,
        rejection_notes: rejectionNotes || null,
        rejected_at: new Date().toISOString(),
      })
      .eq('id', orderId)
      .eq('tenant_slug', order.tenant_slug as string)

    if (updateError) {
      logger.error('Order reject: DB update failed', { requestId, orderId, error: updateError.message })
      trackError(new Error(updateError.message), {
        requestId,
        route: '/api/orders/reject',
        phase: 'update',
        orderId,
      })
      return NextResponse.json({ error: 'Failed to reject order'}, { status: 500 })
    }

    logger.info('Order rejected', { requestId, orderId })

    /** Klantmail direct op de server — niet afhankelijk van een tweede browser-call. */
    let emailSent = false
    let emailError: string | undefined
    try {
      const mailRes = await sendCustomerRejectionEmail(supabaseAdmin, {
        order,
        tenantSlug: order.tenant_slug as string,
        rejectionReason,
        rejectionNotes,
      })
      emailSent = mailRes.sent
      if (!mailRes.sent) emailError = mailRes.error
      if (emailError) logger.warn('Order reject: email issue', { requestId, emailError })
    } catch (mailErr) {
      logger.error('Order reject: email exception', {
        requestId,
        error: mailErr instanceof Error ? mailErr.message : String(mailErr),
      })
      trackError(mailErr, { requestId, route: '/api/orders/reject', phase: 'rejection_email'})
      emailError = 'E-mail versturen mislukt'
    }

    return NextResponse.json({
      success: true,
      emailSent,
      ...(emailError ? { emailError } : {}),
    })
  } catch (error: unknown) {
    logger.error('Order reject error', {
      requestId,
      error: error instanceof Error ? error.message : String(error),
    })
    trackError(error, { requestId, route: '/api/orders/reject', tenantSlug: tenantSlugLog })
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}