import {
  distributeOrderPaymentForZRaport,
  orderCountsTowardRevenueAndZReport,
  type Order,
} from '@/lib/admin-api-order-helpers'
import { getDateBoundsForBelgium } from '@/lib/belgium-date-bounds'

/** Geen `items` — te zwaar voor lijst/dashboard; betalingentabel gebruikt alleen totalen. */
export const OMZET_OVERVIEW_ORDER_COLS =
  'id,order_number,status,payment_status,payment_method,payment_split_cash,payment_split_card,order_type,total,created_at,customer_name,customer_email'

export function getOmzetPaymentsFetchUtcRange(
  period: 'month' | 'year',
  year: number,
  monthIndex: number,
): { startUTC: string; endUTC: string } {
  if (period === 'year') {
    const start = getDateBoundsForBelgium(`${year}-01-01`)
    const end = getDateBoundsForBelgium(`${year}-12-31`)
    return { startUTC: start.startUTC, endUTC: end.endUTC }
  }
  const mm = String(monthIndex + 1).padStart(2, '0')
  const lastDay = new Date(year, monthIndex + 1, 0).getDate()
  const dd = String(lastDay).padStart(2, '0')
  const start = getDateBoundsForBelgium(`${year}-${mm}-01`)
  const end = getDateBoundsForBelgium(`${year}-${mm}-${dd}`)
  return { startUTC: start.startUTC, endUTC: end.endUTC }
}

const NL_MONTHS = [
  'Januari',
  'Februari',
  'Maart',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Augustus',
  'September',
  'Oktober',
  'November',
  'December',
]

export type OmzetPaymentRow = {
  label: string
  receipts: number
  cash: number
  card: number
  total: number
}

function daysInMonth(y: number, m: number): number {
  return new Date(y, m + 1, 0).getDate()
}

function localYmd(y: number, m: number, day: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function validOmzetOrders(orders: Order[]): Order[] {
  return orders.filter((o) => orderCountsTowardRevenueAndZReport(o))
}

export function buildOmzetPaymentsMonthRows(orders: Order[], year: number, month: number): OmzetPaymentRow[] {
  const valid = validOmzetOrders(orders)
  const byYmd = new Map<string, { receipts: number; cash: number; card: number }>()
  for (const o of valid) {
    const t = new Date(o.created_at || '')
    if (Number.isNaN(t.getTime())) continue
    const ymd = localYmd(t.getFullYear(), t.getMonth(), t.getDate())
    const split = distributeOrderPaymentForZRaport(o)
    const cur = byYmd.get(ymd) || { receipts: 0, cash: 0, card: 0 }
    cur.receipts += 1
    cur.cash += split.cash
    cur.card += split.card + split.online
    byYmd.set(ymd, cur)
  }
  const days = daysInMonth(year, month)
  return Array.from({ length: days }, (_, i) => {
    const dayNum = days - i
    const ymd = localYmd(year, month, dayNum)
    const hit = byYmd.get(ymd)
    const cash = hit?.cash ?? 0
    const card = hit?.card ?? 0
    return {
      label: `${dayNum} ${NL_MONTHS[month]}`,
      receipts: hit?.receipts ?? 0,
      cash,
      card,
      total: cash + card,
    }
  })
}

export function buildOmzetPaymentsYearRows(orders: Order[], year: number): OmzetPaymentRow[] {
  return Array.from({ length: 12 }, (_, i) => {
    const mIdx = 11 - i
    const rows = buildOmzetPaymentsMonthRows(orders, year, mIdx)
    return rows.reduce(
      (acc, r) => ({
        label: `${NL_MONTHS[mIdx]} ${year}`,
        receipts: acc.receipts + r.receipts,
        cash: acc.cash + r.cash,
        card: acc.card + r.card,
        total: acc.total + r.total,
      }),
      { label: `${NL_MONTHS[mIdx]} ${year}`, receipts: 0, cash: 0, card: 0, total: 0 },
    )
  })
}

export function sumOmzetPaymentRows(rows: OmzetPaymentRow[]): OmzetPaymentRow {
  const t = rows.reduce(
    (a, r) => ({
      receipts: a.receipts + r.receipts,
      cash: a.cash + r.cash,
      card: a.card + r.card,
      total: a.total + r.total,
    }),
    { receipts: 0, cash: 0, card: 0, total: 0 },
  )
  return { label: 'Totaal', ...t }
}

export { NL_MONTHS }