/**
 * Vast contract — The Lagoon verkoop per medewerker (dec 2026): nooit €0 terwijl bonnen bestaan.
 */
import fs from 'fs'
import path from 'path'
import {
  lagoonStaffSalesBusinessDay,
  lagoonStaffSalesOpeningHours,
  lagoonStaffSalesOrdersForDate,
} from '@/lib/lagoon-staff-sales'
import { lagoonStaffSalesScanBounds, staffSalesDayTotal, buildStaffSalesDayLines } from '@/lib/kassa-staff-sales-day'

const ROOT = process.cwd()

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8')
}

describe('The Lagoon verkoop per medewerker sacred contract', () => {
  it('staff-sales API gebruikt lagoonStaffSalesOrdersForDate + uren-fallback', () => {
    const route = read('src/app/api/kassa/staff-sales/route.ts')
    expect(route).toContain('lagoonStaffSalesOpeningHours')
    expect(route).toContain('lagoonStaffSalesOrdersForDate')
    expect(route).not.toContain('lagoonOrderOnStaffSalesDate')
  })

  it('Hub-shift 18:00: avond + na middernacht t/m sluiting op één dag', () => {
    const hours = lagoonStaffSalesOpeningHours([])
    expect(hours.find((h) => h.day_of_week === 4)?.open_time).toBe('18:00')
  expect(lagoonStaffSalesBusinessDay('2026-12-05T22:00:00.000+01:00', hours)).toBe('2026-12-05')
  expect(lagoonStaffSalesBusinessDay('2026-12-06T01:30:00.000+01:00', hours)).toBe('2026-12-05')
  expect(lagoonStaffSalesBusinessDay('2026-12-06T03:00:00.000+01:00', hours)).toBe(null)

    const evening = '2026-12-04T20:30:00.000Z'
    const afterMidnight = '2026-12-05T00:45:00.000Z'
    const rows = [
      { created_at: evening, kassa_staff_id: 'a', total: 10 },
      { created_at: afterMidnight, kassa_staff_id: 'a', total: 5 },
      { created_at: '2026-12-05T21:00:00.000Z', kassa_staff_id: 'b', total: 99 },
    ]
    const scan = lagoonStaffSalesScanBounds('2026-12-04')
    expect(scan.startUTC < evening && evening < scan.endUTC).toBe(true)
    expect(scan.startUTC < afterMidnight && afterMidnight < scan.endUTC).toBe(true)

    const dec4 = lagoonStaffSalesOrdersForDate(rows, '2026-12-04', [])
    const dec5 = lagoonStaffSalesOrdersForDate(rows, '2026-12-05', [])

    expect(dec4.length).toBe(2)
    expect(dec5.length).toBe(1)
    expect(
      staffSalesDayTotal(buildStaffSalesDayLines([], [], dec4.map((r) => ({ staffId: r.kassa_staff_id, total: r.total })))),
    ).toBe(15)

    const dec4EmptyDb = lagoonStaffSalesOrdersForDate(rows, '2026-12-04', [])
    expect(dec4EmptyDb.length).toBe(2)
  })
})