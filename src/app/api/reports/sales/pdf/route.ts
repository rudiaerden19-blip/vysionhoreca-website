import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getServerSupabaseClient } from '@/lib/supabase-server'
import { verifyTenantOrSuperAdmin } from '@/lib/verify-tenant-access'
import { loadSalesReportPdfMeta } from '@/lib/sales-report/server'
import { renderSalesReportPdf, salesReportPdfFilename } from '@/lib/sales-report/sales-report-pdf'
import type { SalesReportPayload, SalesReportVatFilter } from '@/lib/sales-report/types'

export const maxDuration = 60

const BodySchema = z.object({
  tenantSlug: z.string().min(1),
  dimension: z.enum(['products', 'revenue_groups']).default('products'),
  vatFilter: z.enum(['all', '6', '12', '19', '21']).default('all'),
  payload: z.custom<SalesReportPayload>(),
})

/** PDF uit reeds geladen rapport (geen opnieuw ophalen van alle bonnen). */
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

  const { tenantSlug, dimension, vatFilter, payload } = parsed.data
  const from = payload.meta?.from
  const to = payload.meta?.to
  if (!from || !to) {
    return NextResponse.json({ error: 'Ongeldig rapport' }, { status: 400 })
  }

  const access = await verifyTenantOrSuperAdmin(request, tenantSlug)
  if (!access.authorized) {
    return NextResponse.json({ error: access.error || 'Niet geautoriseerd' }, { status: 403 })
  }

  const client = getServerSupabaseClient()
  if (!client) return NextResponse.json({ error: 'Database niet beschikbaar' }, { status: 503 })

  try {
    const pdfMeta = await loadSalesReportPdfMeta(
      client,
      tenantSlug,
      from,
      to,
      dimension,
      vatFilter as SalesReportVatFilter,
    )
    const pdf = await renderSalesReportPdf(payload, pdfMeta, dimension === 'products')
    const filename = salesReportPdfFilename(from, to)
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    })
  } catch (e) {
    console.error('sales-report pdf:', e)
    return NextResponse.json({ error: 'PDF kon niet worden gemaakt.' }, { status: 500 })
  }
}