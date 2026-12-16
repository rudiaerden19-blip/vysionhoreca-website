import { authFetch } from '@/lib/auth-headers'
import type { SalesReportMoneyRow } from '@/lib/sales-report/types'

export async function fetchZaakAnalyticsRevenueGroups(
  tenantSlug: string,
  fromYmd: string,
  toYmd: string,
  weekday: number | null,
): Promise<SalesReportMoneyRow[]> {
  const qs = new URLSearchParams({
    tenantSlug,
    from: fromYmd,
    to: toYmd,
    dimension: 'revenue_groups',
    vat: 'all',
    timeGrain: 'total',
  })
  if (weekday != null) qs.set('weekday', String(weekday))
  const res = await authFetch(`/api/reports/sales?${qs.toString()}`)
  if (!res.ok) return []
  const json = (await res.json()) as { rows?: SalesReportMoneyRow[] }
  return json.rows ?? []
}