import {
  normalizeKassaJetonDenominations,
  type KassaJetonDenominations,
} from '@/lib/kassa-jeton-math'
import type { SalesReportPaymentSummary } from '@/lib/sales-report/types'

export function salesReportJetonDenominationsFromSettings(
  blackCents: unknown,
  whiteCents: unknown,
): KassaJetonDenominations {
  return normalizeKassaJetonDenominations(blackCents, whiteCents)
}

/** Verberg lege jeton-regel; stuks komen per bon uit de payment-accumulator. */
export function enrichSalesReportPaymentSummaryJeton(
  summary: SalesReportPaymentSummary,
  _denoms?: KassaJetonDenominations,
): SalesReportPaymentSummary {
  return {
    ...summary,
    lines: summary.lines.filter(
      (l) => l.key !== 'jeton' || l.orderCount > 0 || l.amountIncl > 0,
    ),
  }
}