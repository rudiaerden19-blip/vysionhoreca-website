import {
  filterOrdersInCreatedAtRange,
  unionUtcRanges,
  utcRangeCovers,
} from '@/lib/omzet-overview-range'

describe('omzet-overview-range', () => {
  it('unionUtcRanges', () => {
    const a = { startUTC: '2026-01-01T00:00:00Z', endUTC: '2026-01-20T00:00:00Z' }
    const b = { startUTC: '2026-01-10T00:00:00Z', endUTC: '2026-02-01T00:00:00Z' }
    expect(unionUtcRanges(a, b)).toEqual({
      startUTC: '2026-01-01T00:00:00Z',
      endUTC: '2026-02-01T00:00:00Z',
    })
  })

  it('utcRangeCovers', () => {
    const outer = { startUTC: '2026-01-01T00:00:00Z', endUTC: '2026-02-01T00:00:00Z' }
    const inner = { startUTC: '2026-01-10T00:00:00Z', endUTC: '2026-01-20T00:00:00Z' }
    expect(utcRangeCovers(inner, outer)).toBe(true)
    expect(utcRangeCovers(outer, inner)).toBe(false)
  })

  it('filterOrdersInCreatedAtRange', () => {
    const orders = [
      { id: 'a', created_at: '2026-01-05T12:00:00Z' },
      { id: 'b', created_at: '2026-02-05T12:00:00Z' },
    ]
    const out = filterOrdersInCreatedAtRange(orders, '2026-01-01T00:00:00Z', '2026-01-31T23:59:59Z')
    expect(out.map((o) => o.id)).toEqual(['a'])
  })
})