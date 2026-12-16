import type { Order } from '@/lib/admin-api-order-helpers'
import {
  kassaJetonPiecesFromEuroTotal,
  type KassaJetonDenominations,
} from '@/lib/kassa-jeton-math'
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
  jeton: 'Jeton',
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
  'jeton',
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

type Bucket = { amount: number; orderCount: number; jetonPieces: number }

export type SalesReportPaymentAccumulator = {
  buckets: Map<string, Bucket>
  orderCount: number
  totalIncl: number
  jetonDenoms: KassaJetonDenominations | null
}

export function createSalesReportPaymentAccumulator(
  jetonDenoms?: KassaJetonDenominations | null,
): SalesReportPaymentAccumulator {
  return {
    buckets: new Map(),
    orderCount: 0,
    totalIncl: 0,
    jetonDenoms: jetonDenoms ?? null,
  }
}

function bumpPayment(
  buckets: Map<string, Bucket>,
  key: string,
  amount: number,
  countOrder: boolean,
) {
  if (!(amount > 0)) return
  const cur = buckets.get(key) ?? { amount: 0, orderCount: 0, jetonPieces: 0 }
  cur.amount = round2(cur.amount + amount)
  if (countOrder) cur.orderCount += 1
  buckets.set(key, cur)
}

/** Eén bon (reeds binnen fiscale scope) naar betaling-buckets. */
export function ingestSalesReportPaymentOrder(
  acc: SalesReportPaymentAccumulator,
  order: Order,
): void {
  const total = Number(order.total) || 0
  if (total <= 0) return
  acc.orderCount += 1
  acc.totalIncl = round2(acc.totalIncl + total)

  const pm = String(order.payment_method || '').toLowerCase()
  if (pm === 'split') {
    const sc = Number(order.payment_split_cash)
    const sd = Number(order.payment_split_card)
    if (Number.isFinite(sc) && sc > 0) bumpPayment(acc.buckets, 'cash', sc, true)
    if (Number.isFinite(sd) && sd > 0) bumpPayment(acc.buckets, 'card', sd, true)
    if ((!Number.isFinite(sc) || sc <= 0) && (!Number.isFinite(sd) || sd <= 0)) {
      bumpPayment(acc.buckets, 'unknown', total, true)
    }
    return
  }

  if (pm === 'jeton') {
    bumpPayment(acc.buckets, 'jeton', total, true)
    if (acc.jetonDenoms) {
      const cur = acc.buckets.get('jeton')
      if (cur) {
        cur.jetonPieces += kassaJetonPiecesFromEuroTotal(total, acc.jetonDenoms)
      }
    }
    return
  }

  const key = canonicalPaymentKey(pm)
  bumpPayment(acc.buckets, key, total, true)
}

export function finalizeSalesReportPaymentSummary(
  acc: SalesReportPaymentAccumulator,
): SalesReportPaymentSummary {
  const lines: SalesReportPaymentLine[] = [...acc.buckets.entries()]
    .map(([key, b]) => ({
      key,
      label: labelForKey(key),
      amountIncl: b.amount,
      orderCount: b.orderCount,
      jetonPieces: key === 'jeton' && b.jetonPieces > 0 ? b.jetonPieces : undefined,
    }))
    .sort((a, b) => {
      const ai = SORT_KEYS.indexOf(a.key)
      const bi = SORT_KEYS.indexOf(b.key)
      const ar = ai === -1 ? 999 : ai
      const br = bi === -1 ? 999 : bi
      if (ar !== br) return ar - br
      return b.amountIncl - a.amountIncl
    })

  return { lines, totalIncl: acc.totalIncl, orderCount: acc.orderCount }
}

export function buildSalesReportPaymentSummary(
  orders: Order[],
  tenantSlug: string,
  hours: TenantHourRow[],
  query: Pick<SalesReportQuery, 'from' | 'to' | 'weekday' | 'staffId'>,
): SalesReportPaymentSummary {
  const acc = createSalesReportPaymentAccumulator()
  for (const order of orders) {
    if (!salesReportOrderInPeriod(order, tenantSlug, hours, query)) continue
    ingestSalesReportPaymentOrder(acc, order)
  }
  return finalizeSalesReportPaymentSummary(acc)
}