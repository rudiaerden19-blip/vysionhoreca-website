import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getServerSupabaseClient } from '@/lib/supabase-server'
import { verifyTenantOrSuperAdmin } from '@/lib/verify-tenant-access'
import {
  loadSalesReportPayload,
  salesReportCsv,
  loadSalesReportPdfMeta,
} from '@/lib/sales-report/server'
import { renderSalesReportPdf, salesReportPdfFilename } from '@/lib/sales-report/sales-report-pdf'
import type { SalesReportDimension, SalesReportVatFilter } from '@/lib/sales-report/types'

const DateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const DimensionSchema = z.enum([
  'revenue_groups',
  'statistics_groups',
  'order_profiles',
  'floor_plans',
  'configurations',
  'devices',
  'payments',
  'shifts',
  'products',
])

const VatSchema = z.enum(['all', '6', '12', '19', '21'])
const TimeGrainSchema = z.enum(['total', 'day', 'month'])

export const maxDuration = 60

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams
  const tenantSlug = sp.get('tenantSlug') || ''
  const from = sp.get('from') || ''
  const to = sp.get('to') || ''
  const format = sp.get('format') || 'json'
  const dimension = (sp.get('dimension') || 'products') as SalesReportDimension
  const vatFilter = (sp.get('vat') || 'all') as SalesReportVatFilter
  const staffId = sp.get('staffId') || null
  const timeGrain = (sp.get('timeGrain') || 'total') as 'total' | 'day' | 'month'
  const weekdayRaw = sp.get('weekday')
  const weekday =
    weekdayRaw != null && weekdayRaw !== '' && Number.isFinite(Number(weekdayRaw))
      ? Number(weekdayRaw)
      : null

  if (!tenantSlug || !DateSchema.safeParse(from).success || !DateSchema.safeParse(to).success || from > to) {
    return NextResponse.json({ error: 'Ongeldige periode.' }, { status: 400 })
  }
  if (!DimensionSchema.safeParse(dimension).success) {
    return NextResponse.json({ error: 'Ongeldige dimensie.' }, { status: 400 })
  }
  if (!VatSchema.safeParse(vatFilter).success) {
    return NextResponse.json({ error: 'Ongeldig BTW-filter.' }, { status: 400 })
  }
  if (!TimeGrainSchema.safeParse(timeGrain).success) {
    return NextResponse.json({ error: 'Ongeldige tijdsindeling.' }, { status: 400 })
  }

  if (
    dimension !== 'revenue_groups' &&
    dimension !== 'products'
  ) {
    if (format === 'json') {
      return NextResponse.json({
        rows: [],
        totals: null,
        vatSubtotals: [],
        paymentSummary: { lines: [], totalIncl: 0, orderCount: 0 },
        meta: { from, to, orderCount: 0 },
        comingSoon: true,
      })
    }
    return NextResponse.json({ error: 'Dimensie nog niet beschikbaar.' }, { status: 501 })
  }

  const access = await verifyTenantOrSuperAdmin(request, tenantSlug)
  if (!access.authorized) {
    return NextResponse.json({ error: access.error || 'Niet geautoriseerd' }, { status: 403 })
  }

  const client = getServerSupabaseClient()
  if (!client) return NextResponse.json({ error: 'Database niet beschikbaar' }, { status: 503 })

  const payload = await loadSalesReportPayload(client, tenantSlug, {
    from,
    to,
    vatFilter,
    dimension,
    timeGrain,
    staffId: staffId && staffId !== 'all' ? staffId : null,
    weekday,
  })

  if (format === 'csv') {
    const csv = salesReportCsv(payload, dimension)
    const filename = `vysion-verkooprapport-${from}-${to}.csv`
    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    })
  }

  if (format === 'pdf') {
    try {
      const pdfMeta = await loadSalesReportPdfMeta(client, tenantSlug, from, to, dimension, vatFilter)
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

  return NextResponse.json(payload)
}