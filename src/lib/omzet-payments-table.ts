import {
  distributeOrderPaymentForZRaport,
  orderCountsTowardRevenueAndZReport,
  type Order,
} from '@/lib/admin-api-order-helpers'
import { salesReportJetonPiecesFromEuro } from '@/lib/sales-report/jeton-pieces-simple'
import type { KassaJetonDenominations } from '@/lib/kassa-jeton-math'
import { resolveTenantFiscalDay } from '@/lib/lagoon-fiscal-day'
import { monthBoundsUtcForYearMonth } from '@/lib/revenue-fiscal-stats'
import { getTenantBusinessDayBounds, type TenantHourRow } from '@/lib/tenant-business-day'

/** Geen `items` — te zwaar voor lijst/dashboard; betalingentabel gebruikt alleen totalen. */
export const OMZET_OVERVIEW_ORDER_COLS =
  'id,order_number,status,payment_status,payment_method,payment_split_cash,payment_split_card,order_type,total,created_at,customer_name,customer_email'

export function getOmzetPaymentsFetchUtcRange(
  period: 'month' | 'year',
  year: number,
  monthIndex: number,
  hours: TenantHourRow[] = [],
): { startUTC: string; endUTC: string } {
  if (period === 'year') {
    const start = getTenantBusinessDayBounds(`${year}-01-01`, hours).startUTC
    const end = getTenantBusinessDayBounds(`${year}-12-31`, hours).endUTC
    return { startUTC: start, endUTC: end }
  }
  const { startUTC, endUTC } = monthBoundsUtcForYearMonth(year, monthIndex + 1, undefined, hours)
  return { startUTC, endUTC }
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
  /** Fysieke jetons (stuks) = jeton-omzet € ÷ 3. */
  jeton: number
  /** Omzet betaald met jeton (€), voor periodetotaal. */
  jetonEuro: number
  total: number
}

function isJetonPaymentOrder(order: Pick<Order, 'payment_method'>): boolean {
  return String(order.payment_method || '').toLowerCase() === 'jeton'
}

function emptyOmzetPaymentBucket(): {
  receipts: number
  cash: number
  card: number
  jetonEuro: number
} {
  return { receipts: 0, cash: 0, card: 0, jetonEuro: 0 }
}

export function omzetPaymentsTableShowsJetonColumn(rows: OmzetPaymentRow[]): boolean {
  return rows.some((r) => r.jeton > 0)
}

function daysInMonth(y: number, m: number): number {
  return new Date(y, m + 1, 0).getDate()
}

function fiscalYmdForOrder(
  tenantSlug: string,
  order: Order,
  hours: TenantHourRow[],
): string | null {
  return resolveTenantFiscalDay(tenantSlug, String(order.created_at || ''), hours)
}

function validOmzetOrders(orders: Order[]): Order[] {
  return orders.filter((o) => orderCountsTowardRevenueAndZReport(o))
}

export function buildOmzetPaymentsMonthRows(
  orders: Order[],
  year: number,
  month: number,
  tenantSlug: string,
  hours: TenantHourRow[] = [],
  _jetonDenoms?: KassaJetonDenominations | null,
): OmzetPaymentRow[] {
  const valid = validOmzetOrders(orders)
  const byFiscal = new Map<string, ReturnType<typeof emptyOmzetPaymentBucket>>()
  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`

  for (const o of valid) {
    const fiscal = fiscalYmdForOrder(tenantSlug, o, hours)
    if (!fiscal || !fiscal.startsWith(monthPrefix)) continue
    const cur = byFiscal.get(fiscal) ?? emptyOmzetPaymentBucket()
    cur.receipts += 1
    if (isJetonPaymentOrder(o)) {
      const euros = Number(o.total) || 0
      cur.jetonEuro += euros
    } else {
      const split = distributeOrderPaymentForZRaport(o)
      cur.cash += split.cash
      cur.card += split.card + split.online
    }
    byFiscal.set(fiscal, cur)
  }

  const days = daysInMonth(year, month)
  return Array.from({ length: days }, (_, i) => {
    const dayNum = days - i
    const mm = String(month + 1).padStart(2, '0')
    const dd = String(dayNum).padStart(2, '0')
    const ymd = `${year}-${mm}-${dd}`
    const hit = byFiscal.get(ymd)
    const cash = hit?.cash ?? 0
    const card = hit?.card ?? 0
    const jetonEuro = hit?.jetonEuro ?? 0
    return {
      label: `${dayNum} ${NL_MONTHS[month]}`,
      receipts: hit?.receipts ?? 0,
      cash,
      card,
      jetonEuro,
      jeton: salesReportJetonPiecesFromEuro(jetonEuro),
      total: cash + card + jetonEuro,
    }
  })
}

export function buildOmzetPaymentsYearRows(
  orders: Order[],
  year: number,
  tenantSlug: string,
  hours: TenantHourRow[] = [],
  jetonDenoms?: KassaJetonDenominations | null,
): OmzetPaymentRow[] {
  return Array.from({ length: 12 }, (_, i) => {
    const mIdx = 11 - i
    const rows = buildOmzetPaymentsMonthRows(
      orders,
      year,
      mIdx,
      tenantSlug,
      hours,
      jetonDenoms,
    )
    const acc = rows.reduce(
      (a, r) => ({
        label: `${NL_MONTHS[mIdx]} ${year}`,
        receipts: a.receipts + r.receipts,
        cash: a.cash + r.cash,
        card: a.card + r.card,
        jetonEuro: a.jetonEuro + (r.jetonEuro ?? 0),
        jeton: 0,
        total: a.total + r.total,
      }),
      {
        label: `${NL_MONTHS[mIdx]} ${year}`,
        receipts: 0,
        cash: 0,
        card: 0,
        jetonEuro: 0,
        jeton: 0,
        total: 0,
      },
    )
    return {
      ...acc,
      jeton: salesReportJetonPiecesFromEuro(acc.jetonEuro),
    }
  })
}

export function sumOmzetPaymentRows(rows: OmzetPaymentRow[]): OmzetPaymentRow {
  const t = rows.reduce(
    (a, r) => ({
      receipts: a.receipts + r.receipts,
      cash: a.cash + r.cash,
      card: a.card + r.card,
      jetonEuro: a.jetonEuro + (r.jetonEuro ?? 0),
      total: a.total + r.total,
    }),
    { receipts: 0, cash: 0, card: 0, jetonEuro: 0, total: 0 },
  )
  return {
    label: 'Totaal',
    ...t,
    jeton: salesReportJetonPiecesFromEuro(t.jetonEuro),
  }
}

export { NL_MONTHS }