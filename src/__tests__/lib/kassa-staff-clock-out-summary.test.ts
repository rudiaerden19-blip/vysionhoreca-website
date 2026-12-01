import { emptyStaffClockOutSummary, staffClockOutSalesBounds } from '@/lib/kassa-staff-clock-out-summary'

describe('kassa-staff-clock-out-summary', () => {
  it('bounds = sessie inklok t/m uitklok', () => {
    expect(
      staffClockOutSalesBounds('2026-03-01T18:00:00.000Z', '2026-03-02T02:00:00.000Z'),
    ).toEqual({
      startUTC: '2026-03-01T18:00:00.000Z',
      endUTC: '2026-03-02T02:00:00.000Z',
    })
  })

  it('weigert lege grenzen', () => {
    expect(() => staffClockOutSalesBounds('', 'x')).toThrow('staff_clock_session_bounds_missing')
  })

  it('lege samenvatting is nul bonnen', () => {
    expect(emptyStaffClockOutSummary()).toEqual({ total: 0, order_count: 0, orders: [] })
  })
})