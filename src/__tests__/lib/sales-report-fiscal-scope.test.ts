import type { Order } from '@/lib/admin-api-order-helpers'
import { businessDayForOrder, type TenantHourRow } from '@/lib/tenant-business-day'
import { buildSalesReportPaymentSummary } from '@/lib/sales-report/payments'

/** Vrijdag 18:00 – zaterdag 02:00 (België). */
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

describe('sales-report fiscal scope', () => {
  it('telt nachtverkoop bij vorige werkdag, niet bij kalendernieuwe dag', () => {
    const orders = [
      {
        order_type: 'DINE_IN',
        status: 'completed',
        payment_status: 'paid',
        payment_method: 'CASH',
        total: 50,
        created_at: '2026-12-12T00:30:00+01:00',
      },
    ] as unknown as Order[]
    const fiscalFriday = businessDayForOrder('2026-12-12T00:30:00+01:00', overnightFriday)
    expect(fiscalFriday).toBe('2026-12-11')

    const onFriday = buildSalesReportPaymentSummary(orders, 'demo', overnightFriday, {
      from: '2026-12-11',
      to: '2026-12-11',
    })
    expect(onFriday.totalIncl).toBe(50)

    const onSaturday = buildSalesReportPaymentSummary(orders, 'demo', overnightFriday, {
      from: '2026-12-12',
      to: '2026-12-12',
    })
    expect(onSaturday.totalIncl).toBe(0)
  })
})