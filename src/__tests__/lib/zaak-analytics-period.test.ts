import {
  zaakAnalyticsComparisonRange,
  zaakAnalyticsResolvePreset,
} from '@/lib/zaak-analytics/period'

describe('zaak-analytics-period', () => {
  it('last_7_days ends on today', () => {
    const r = zaakAnalyticsResolvePreset('last_7_days', { businessTodayYmd: '2026-12-16' })
    expect(r.endYmd).toBe('2026-12-16')
    expect(r.startYmd).toBe('2026-12-10')
  })

  it('same_days_prev_year shifts 364 days', () => {
    const primary = { startYmd: '2026-12-09', endYmd: '2026-12-15' }
    const cmp = zaakAnalyticsComparisonRange(primary, 'same_days_prev_year')
    expect(cmp.startYmd).toBe('2025-12-10')
    expect(cmp.endYmd).toBe('2025-12-16')
  })
})