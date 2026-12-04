import {
  addDaysToBelgiumYMD,
  belgiumLocalToUtcIso,
  getBelgiumDateString,
  getDateBoundsForBelgium,
} from '@/lib/belgium-date-bounds'
import {
  businessDayForOrder,
  getCurrentBusinessDay,
  getTenantBusinessDayBounds,
  type TenantHourRow,
} from '@/lib/tenant-business-day'

/** Inclusief vandaag: de eigenaar kan 30 kalenderdagen terugkijken. */
export const STAFF_SALES_VISIBLE_DAYS = 30

const YMD = /^\d{4}-\d{2}-\d{2}$/

export type StaffSalesDayLine = {
  staffId: string
  name: string
  total: number
  orderCount: number
}

export function staffSalesVisibleRange(todayYmd: string): { minYmd: string; maxYmd: string } {
  return {
    minYmd: addDaysToBelgiumYMD(todayYmd, -(STAFF_SALES_VISIBLE_DAYS - 1)),
    maxYmd: todayYmd,
  }
}

export function isStaffSalesDateVisible(dateYmd: string, todayYmd: string): boolean {
  if (!YMD.test(dateYmd) || !YMD.test(todayYmd)) return false
  const { minYmd, maxYmd } = staffSalesVisibleRange(todayYmd)
  return dateYmd >= minYmd && dateYmd <= maxYmd
}

/**
 * The Lagoon: dezelfde shift als de openingsuren (tot na middernacht).
 * Andere tenants: kalenderdag 00:00–23:59, ongewijzigd.
 * Na middernacht, zolang de shift nog open is, telt een te nieuwe datum nog bij die shift.
 */
export function resolveStaffSalesWindow(input: {
  requestedYmd: string
  now: Date
  lagoon: boolean
  hours: TenantHourRow[]
}): { date: string; today: string; startUTC: string; endUTC: string } | null {
  const today = input.lagoon
    ? getCurrentBusinessDay(input.now, input.hours)
    : getBelgiumDateString(input.now)
  let date = input.requestedYmd
  if (input.lagoon && YMD.test(date) && date > today) date = today
  if (!isStaffSalesDateVisible(date, today)) return null
  const bounds = input.lagoon
    ? getTenantBusinessDayBounds(date, input.hours)
    : getDateBoundsForBelgium(date)
  return { date, today, startUTC: bounds.startUTC, endUTC: bounds.endUTC }
}

/**
 * The Lagoon: haal een ruim venster op en wijs elke bon daarna toe aan de shift.
 * Een te smalle grens (sluiting 02:00 op dezelfde dag) leverde 0 bonnen op
 * terwijl de avond wel verkocht was.
 */
export function lagoonStaffSalesScanBounds(dateYmd: string): { startUTC: string; endUTC: string } {
  return {
    startUTC: belgiumLocalToUtcIso(addDaysToBelgiumYMD(dateYmd, -1), '12:00'),
    endUTC: belgiumLocalToUtcIso(addDaysToBelgiumYMD(dateYmd, 2), '06:00'),
  }
}

export function lagoonOrderOnStaffSalesDate(
  createdAt: string,
  dateYmd: string,
  hours: TenantHourRow[],
): boolean {
  const stamp = String(createdAt ?? '').trim()
  if (!stamp) return false
  return businessDayForOrder(stamp, hours) === dateYmd
}

/**
 * Zelfde bonnen als het uitklok-overzicht: betaald, met kassa-medewerker.
 * Actieve medewerkers zonder verkoop blijven op €0 staan.
 */
export function buildStaffSalesDayLines(
  activeStaff: { id: string; name: string }[],
  extraStaff: { id: string; name: string }[],
  orders: { staffId: string | null | undefined; total: unknown }[],
): StaffSalesDayLine[] {
  const totals = new Map<string, { cents: number; orderCount: number }>()
  for (const order of orders) {
    const staffId = String(order.staffId ?? '').trim()
    if (!staffId) continue
    const cents = Math.round((Number(order.total) || 0) * 100)
    const current = totals.get(staffId) ?? { cents: 0, orderCount: 0 }
    current.cents += cents
    current.orderCount += 1
    totals.set(staffId, current)
  }

  const names = new Map<string, string>()
  for (const staff of activeStaff) {
    const id = String(staff.id ?? '').trim()
    if (!id) continue
    names.set(id, String(staff.name ?? '').trim())
  }
  for (const staff of extraStaff) {
    const id = String(staff.id ?? '').trim()
    if (!id || names.has(id)) continue
    names.set(id, String(staff.name ?? '').trim())
  }
  for (const staffId of totals.keys()) {
    if (!names.has(staffId)) names.set(staffId, '')
  }

  const lines: StaffSalesDayLine[] = [...names.keys()].map((staffId) => {
    const bucket = totals.get(staffId)
    return {
      staffId,
      name: names.get(staffId) ?? '',
      total: (bucket?.cents ?? 0) / 100,
      orderCount: bucket?.orderCount ?? 0,
    }
  })

  lines.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'nl') || a.staffId.localeCompare(b.staffId))
  return lines
}

export function staffSalesDayTotal(lines: StaffSalesDayLine[]): number {
  const cents = lines.reduce((sum, line) => sum + Math.round(line.total * 100), 0)
  return cents / 100
}
