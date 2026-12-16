import {
  kassaJetonPiecesFromEuroTotal,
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

/** Jeton-regel: stuks naast euro (bon-total); lege regels weg. */
export function enrichSalesReportPaymentSummaryJeton(
  summary: SalesReportPaymentSummary,
  denoms: KassaJetonDenominations,
): SalesReportPaymentSummary {
  const lines = summary.lines
    .filter((l) => l.key !== 'jeton' || l.orderCount > 0 || l.amountIncl > 0)
    .map((line) => {
      if (line.key !== 'jeton') return line
      return {
        ...line,
        jetonPieces:
          line.amountIncl > 0
            ? kassaJetonPiecesFromEuroTotal(line.amountIncl, denoms)
            : 0,
      }
    })
  return { ...summary, lines }
}