import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getServerSupabaseClient } from '@/lib/supabase-server'
import { verifyTenantOrSuperAdmin } from '@/lib/verify-tenant-access'
import { loadZaakAnalyticsServerBundle } from '@/lib/zaak-analytics/server-bundle'
import type { ZaakAnalyticsInterval } from '@/lib/zaak-analytics/period'

const DateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const IntervalSchema = z.enum(['hour', 'day', 'week', 'month'])

export const runtime = 'nodejs'
export const maxDuration = 120

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams
  const tenantSlug = sp.get('tenantSlug')?.trim() || ''
  const from = sp.get('from')?.trim() || ''
  const to = sp.get('to')?.trim() || ''
  const compareFrom = sp.get('compareFrom')?.trim() || ''
  const compareTo = sp.get('compareTo')?.trim() || ''
  const interval = (sp.get('interval') || 'day') as ZaakAnalyticsInterval
  const weekdaysRaw = sp.get('weekdays')?.trim()

  if (!tenantSlug || !DateSchema.safeParse(from).success || !DateSchema.safeParse(to).success || from > to) {
    return NextResponse.json({ error: 'Ongeldige periode.' }, { status: 400 })
  }
  if (!IntervalSchema.safeParse(interval).success) {
    return NextResponse.json({ error: 'Ongeldig interval.' }, { status: 400 })
  }
  const compareRange =
    compareFrom &&
    compareTo &&
    DateSchema.safeParse(compareFrom).success &&
    DateSchema.safeParse(compareTo).success &&
    compareFrom <= compareTo
      ? { startYmd: compareFrom, endYmd: compareTo }
      : null

  let weekdays: number[] | null = null
  if (weekdaysRaw) {
    const parsed = weekdaysRaw
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 0 && n <= 6)
    if (parsed.length > 0 && parsed.length < 7) weekdays = parsed
  }

  const access = await verifyTenantOrSuperAdmin(request, tenantSlug)
  if (!access.authorized) {
    return NextResponse.json({ error: access.error || 'Niet geautoriseerd' }, { status: 403 })
  }

  const client = getServerSupabaseClient()
  if (!client) {
    return NextResponse.json({ error: 'Database niet beschikbaar' }, { status: 503 })
  }

  try {
    const bundle = await loadZaakAnalyticsServerBundle(
      client,
      tenantSlug,
      { startYmd: from, endYmd: to },
      compareRange,
      interval,
      weekdays,
    )
    return NextResponse.json(bundle)
  } catch (e) {
    console.error('zaak-analytics bundle:', e)
    return NextResponse.json({ error: 'Kon analytics niet laden.' }, { status: 500 })
  }
}