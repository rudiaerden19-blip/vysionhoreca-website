import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getServerSupabaseClient } from '@/lib/supabase-server'
import { verifyTenantOrSuperAdmin } from '@/lib/verify-tenant-access'
import { updateSalesReportProductCostPrice } from '@/lib/sales-report/server'

const BodySchema = z.object({
  tenantSlug: z.string().min(1),
  productId: z.string().uuid(),
  costPrice: z.number().finite().min(0).nullable(),
})

export async function POST(request: NextRequest) {
  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return NextResponse.json({ error: 'Ongeldige JSON' }, { status: 400 })
  }

  const parsed = BodySchema.safeParse(raw)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Ongeldige aanvraag' }, { status: 400 })
  }

  const { tenantSlug, productId, costPrice } = parsed.data
  const access = await verifyTenantOrSuperAdmin(request, tenantSlug)
  if (!access.authorized) {
    return NextResponse.json({ error: access.error || 'Niet geautoriseerd' }, { status: 403 })
  }

  const client = getServerSupabaseClient()
  if (!client) return NextResponse.json({ error: 'Database niet beschikbaar' }, { status: 503 })

  const result = await updateSalesReportProductCostPrice(client, tenantSlug, productId, costPrice)
  if (!result.ok) {
    return NextResponse.json({ error: result.error || 'Opslaan mislukt' }, { status: 400 })
  }

  return NextResponse.json({ ok: true, costPrice })
}