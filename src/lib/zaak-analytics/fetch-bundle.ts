import { authFetch } from '@/lib/auth-headers'
import type { ZaakAnalyticsInterval } from '@/lib/zaak-analytics/period'
import type { ZaakAnalyticsServerBundle } from '@/lib/zaak-analytics/server-bundle'

export async function fetchZaakAnalyticsBundle(
  tenantSlug: string,
  from: string,
  to: string,
  interval: ZaakAnalyticsInterval,
  compareFrom: string | null,
  compareTo: string | null,
  weekdays: number[] | null,
): Promise<ZaakAnalyticsServerBundle | null> {
  const qs = new URLSearchParams({
    tenantSlug,
    from,
    to,
    interval,
  })
  if (compareFrom && compareTo) {
    qs.set('compareFrom', compareFrom)
    qs.set('compareTo', compareTo)
  }
  if (weekdays && weekdays.length > 0 && weekdays.length < 7) {
    qs.set('weekdays', weekdays.join(','))
  }
  const res = await authFetch(`/api/reports/zaak-analytics?${qs.toString()}`)
  if (!res.ok) return null
  return (await res.json()) as ZaakAnalyticsServerBundle
}