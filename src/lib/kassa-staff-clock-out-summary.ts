export type StaffClockOutSummaryOrder = { order_number: number; total: number }

export type StaffClockOutSummaryPayload = {
  total: number
  order_count: number
  orders: StaffClockOutSummaryOrder[]
}

/** Verkoop voor uitklok-overzicht: alleen tussen inklok- en uitkloktijd. */
export function staffClockOutSalesBounds(
  clockInAt: string,
  clockOutAt: string,
): { startUTC: string; endUTC: string } {
  const startUTC = String(clockInAt ?? '').trim()
  const endUTC = String(clockOutAt ?? '').trim()
  if (!startUTC || !endUTC) {
    throw new Error('staff_clock_session_bounds_missing')
  }
  return { startUTC, endUTC }
}

export function emptyStaffClockOutSummary(): StaffClockOutSummaryPayload {
  return { total: 0, order_count: 0, orders: [] }
}