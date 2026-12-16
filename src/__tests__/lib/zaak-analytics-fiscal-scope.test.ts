import type { Order } from '@/lib/admin-api-order-helpers'
import { zaakAnalyticsOrderInFiscalRange } from '@/lib/zaak-analytics/fiscal-scope'
import type { TenantHourRow } from '@/lib/tenant-business-day'

const overnightHours: TenantHourRow[] = Array.from({ length: 7 }, (_, day_of_week) => ({
  day_of_week,
  is_open: true,
  open_time: '10:00',
  close_time: '02:00',
  has_shift2: false,
  open_time_2: null,
  close_time_2: null,
}))

describe('zaakAnalyticsOrderInFiscalRange', () => {
  it('telt nachtverkoop na middernacht nog bij vorige kassadag', () => {
    const order = {
      id: '1',
      status: 'completed',
      payment_status: 'paid',
      payment_method: 'cash',
      order_type: 'TAKEAWAY',
      total: 50,
      created_at: '2026-03-02T00:30:00.000Z',
    } as Order
    const range = { startYmd: '2026-03-01', endYmd: '2026-03-01' }
    const inFiscal = zaakAnalyticsOrderInFiscalRange(order, 'demo-frituur', overnightHours, range, null)
    const midday = zaakAnalyticsOrderInFiscalRange(
      { ...order, created_at: '2026-03-02T12:00:00.000Z' },
      'demo-frituur',
      overnightHours,
      { startYmd: '2026-03-01', endYmd: '2026-03-01' },
      null,
    )
    expect(inFiscal).toBe(true)
    expect(midday).toBe(false)
  })
})