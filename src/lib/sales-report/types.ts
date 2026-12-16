export const SALES_REPORT_VAT_STEPS = [6, 12, 19, 21] as const
export type SalesReportVatStep = (typeof SALES_REPORT_VAT_STEPS)[number]

export type SalesReportVatFilter = SalesReportVatStep | 'all'

export type SalesReportDimension =
  | 'revenue_groups'
  | 'statistics_groups'
  | 'order_profiles'
  | 'floor_plans'
  | 'configurations'
  | 'devices'
  | 'payments'
  | 'shifts'
  | 'products'

export type SalesReportPeriodPreset =
  | 'ytd'
  | 'weekends_this_year'
  | 'weekends_vs_last_year'
  | 'vs_last_year'
  | 'custom'

/** Totaal in periode, of rijen per fiscale dag / kalendermaand. */
export type SalesReportTimeGrain = 'total' | 'day' | 'month'

export type SalesReportQuery = {
  from: string
  to: string
  compareFrom?: string | null
  compareTo?: string | null
  weekday?: number | null
  staffId?: string | null
  vatFilter: SalesReportVatFilter
  dimension: SalesReportDimension
  timeGrain: SalesReportTimeGrain
}

export type SalesReportMoneyRow = {
  key: string
  /** menu_products.id bij dimensie producten; anders null. */
  productId: string | null
  /** YYYY-MM-DD of YYYY-MM bij dag/maand-weergave. */
  periodKey: string | null
  label: string
  pctGrossShare: number
  pctOrders: number
  pctQuantity: number
  salesIncl: number
  grossIncl: number
  /** Bruto alleen van bonnen niet betaald met jeton (voor winst). */
  profitGrossIncl?: number
  /** Verkochte stuks op dezelfde bonnen als profitGrossIncl. */
  profitQuantity?: number
  netExcl: number
  orderCount: number
  quantity: number
  catalogUnitPrice: number | null
  avgSaleUnitPrice: number | null
  purchaseUnitPrice: number | null
  marginPerUnit: number | null
}

export type SalesReportTotals = SalesReportMoneyRow

export type SalesReportVatSubtotal = {
  vatRate: number
  salesIncl: number
  grossIncl: number
  netExcl: number
  quantity: number
}

export type SalesReportPaymentLine = {
  key: string
  label: string
  amountIncl: number
  orderCount: number
  /** Alleen betaalwijze jeton: fysieke stuks (niet euro in UI). */
  jetonPieces?: number
}

export type SalesReportPaymentSummary = {
  lines: SalesReportPaymentLine[]
  totalIncl: number
  orderCount: number
}

export type SalesReportPayload = {
  rows: SalesReportMoneyRow[]
  totals: SalesReportTotals
  vatSubtotals: SalesReportVatSubtotal[]
  paymentSummary: SalesReportPaymentSummary
  meta: {
    from: string
    to: string
    orderCount: number
    businessName?: string
  }
}