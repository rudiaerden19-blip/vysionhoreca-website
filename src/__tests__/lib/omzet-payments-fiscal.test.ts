import type { Order } from '@/lib/admin-api-order-helpers'
import { normalizeKassaJetonDenominations } from '@/lib/kassa-jeton-math'
import { buildOmzetPaymentsMonthRows } from '@/lib/omzet-payments-table'
import type { TenantHourRow } from '@/lib/tenant-business-day'

const DENOMS = normalizeKassaJetonDenominations(300, 50)

const overnightFriday: TenantHourRow[] = [
  {
    day_of_week: 4,
    is_open: true,
    open_time: '18:00',
    close_time: '02:00',
    has_shift2: false,
    open_time_2: null,
    close_time_2: null,
  },
]

describe('omzet payments fiscal', () => {
  it('bucket na middernacht op fiscale dag', () => {
    const orders = [
      {
        order_type: 'DINE_IN',
        status: 'completed',
        payment_status: 'paid',
        payment_method: 'CASH',
        total: 40,
        created_at: '2026-12-12T00:30:00+01:00',
      },
    ] as unknown as Order[]
    const rows = buildOmzetPaymentsMonthRows(
      orders,
      2026,
      11,
      'demo',
      overnightFriday,
      DENOMS,
    )
    const friday = rows.find((r) => r.label.startsWith('11 '))
    const saturday = rows.find((r) => r.label.startsWith('12 '))
    expect(friday?.total).toBe(40)
    expect(saturday?.total).toBe(0)
  })

  it('jeton apart van PIN (zoals verkooprapport producten)', () => {
    const orders = [
      {
        order_type: 'DINE_IN',
        status: 'completed',
        payment_status: 'paid',
        payment_method: 'jeton',
        total: 50,
        created_at: '2026-12-12T14:00:00+01:00',
      },
      {
        order_type: 'DINE_IN',
        status: 'completed',
        payment_status: 'paid',
        payment_method: 'pin',
        total: 20,
        created_at: '2026-12-12T15:00:00+01:00',
      },
    ] as unknown as Order[]
    const rows = buildOmzetPaymentsMonthRows(orders, 2026, 11, 'demo', [], DENOMS)
    const day12 = rows.find((r) => r.label.startsWith('12 '))
    expect(day12?.jeton).toBe(16)
    expect(day12?.card).toBe(20)
    expect(day12?.total).toBe(70)
  })
})