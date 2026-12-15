/**
 * The Lagoon: Z-rapport dag = Hub-shift (zelfde als verkoop per medewerker).
 */
import { resolveOrderReportDateForZ } from '@/lib/lagoon-fiscal-day'
import { lagoonStaffSalesOpeningHours } from '@/lib/lagoon-staff-sales'

describe('Lagoon Z-rapport vs shift-dag', () => {
  const tenant = 'thelagoon'
  const hours = lagoonStaffSalesOpeningHours()

  it('11 en 12 dec niet op één rapportdatum (geen 6102 op 11)', () => {
    const shifts = [
      {
        reportDate: '2026-12-11',
        closedAt: '2026-12-13T06:18:15.476+00:00',
      },
    ]
    const friEvening = '2026-12-11T21:00:00+01:00'
    const satAfterMidnight = '2026-12-12T01:30:00+01:00'
    const satEvening = '2026-12-12T22:00:00+01:00'

    expect(resolveOrderReportDateForZ(tenant, friEvening, hours, shifts)).toBe('2026-12-11')
    expect(resolveOrderReportDateForZ(tenant, satAfterMidnight, hours, shifts)).toBe('2026-12-11')
    expect(resolveOrderReportDateForZ(tenant, satEvening, hours, shifts)).toBe('2026-12-12')
  })
})