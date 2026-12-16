import type { Order } from '@/lib/admin-api-order-helpers'
import { salesReportOrderInPeriod } from '@/lib/sales-report/fiscal-scope'
import type {
  SalesReportPaymentLine,
  SalesReportPaymentSummary,
  SalesReportQuery,
} from '@/lib/sales-report/types'
import type { TenantHourRow } from '@/lib/tenant-business-day'

const METHOD_LABELS: Record<string, string> = {
  cash: 'Contant',
  contant: 'Contant',
  card: 'PIN / kaart',
  pin: 'PIN / kaart',
  kaart: 'PIN / kaart',
  bancontact: 'Bancontact',
  visa: 'Visa',
  mastercard: 'Mastercard',
  creditcard: 'Creditcard',
  credit_card: 'Creditcard',
  maestro: 'Maestro',
  ideal: 'iDEAL',
  paypal: 'PayPal',
  online: 'Online betaling',
  unknown: 'Onbekend',
}

const SORT_KEYS = [
  'cash',
  'bancontact',
  'card',
  'visa',
  'mastercard',
  'creditcard',
  'maestro',
  'ideal',
  'paypal',
  'online',
  'unknown',
]

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function canonicalPaymentKey(raw: string): string {
  const m = raw.toLowerCase().trim()
  if (m === 'contant') return 'cash'
  if (m === 'pin' || m === 'kaart') return 'card'
  if (m === 'credit_card') return 'creditcard'
  if (!m) return 'unknown'
  return m
}

function labelForKey(key: string): string {
  return METHOD_LABELS[key] ?? (key ? key.charAt(0).toUpperCase() + key.slice(1) : METHOD_LABELS.unknown)
}

type Bucket = { amount: number; orderCount: number }

export function buildSalesReportPaymentSummary(
  orders: Order[],
  tenantSlug: string,
  hours: TenantHourRow[],
  query: Pick<SalesReportQuery, 'from' | 'to' | 'weekday' | 'staffId'>,
): SalesReportPaymentSummary {
  const buckets = new Map<string, Bucket>()
  let orderCount = 0
  let totalIncl = 0

  const bump = (key: string, amount: number, countOrder: boolean) => {
    if (!(amount > 0)) return
    const cur = buckets.get(key) ?? { amount: 0, orderCount: 0 }
    cur.amount = round2(cur.amount + amount)
    if (countOrder) cur.orderCount += 1
    buckets.set(key, cur)
  }

  for (const order of orders) {
    if (!salesReportOrderInPeriod(order, tenantSlug, hours, query)) continue
    const total = Number(order.total) || 0
    if (total <= 0) continue
    orderCount += 1
    totalIncl = round2(totalIncl + total)

    const pm = String(order.payment_method || '').toLowerCase()
    if (pm === 'split') {
      const sc = Number(order.payment_split_cash)
      const sd = Number(order.payment_split_card)
      if (Number.isFinite(sc) && sc > 0) bump('cash', sc, true)
      if (Number.isFinite(sd) && sd > 0) bump('card', sd, true)
      if ((!Number.isFinite(sc) || sc <= 0) && (!Number.isFinite(sd) || sd <= 0)) {
        bump('unknown', total, true)
      }
      continue
    }

    const key = canonicalPaymentKey(pm)
    bump(key, total, true)
  }

  const lines: SalesReportPaymentLine[] = [...buckets.entries()]
    .map(([key, b]) => ({
      key,
      label: labelForKey(key),
      amountIncl: b.amount,
      orderCount: b.orderCount,
    }))
    .sort((a, b) => {
      const ai = SORT_KEYS.indexOf(a.key)
      const bi = SORT_KEYS.indexOf(b.key)
      const ar = ai === -1 ? 999 : ai
      const br = bi === -1 ? 999 : bi
      if (ar !== br) return ar - br
      return b.amountIncl - a.amountIncl
    })

  return { lines, totalIncl, orderCount }
}