import { isJetonSaleItemName } from '@/lib/kassa-jeton-overview'

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/** Leeg veld = geen aankoopprijs; anders niet-negatief getal (komma of punt). */
export function parseMenuProductCostPrice(
  raw: string,
): number | null | 'invalid' {
  const t = raw.trim().replace(/\s/g, '').replace(',', '.')
  if (t === '') return null
  const n = Number(t)
  if (!Number.isFinite(n) || n < 0) return 'invalid'
  return round2(n)
}

export function salesReportMarginPerUnit(
  avgSaleUnitPrice: number | null,
  purchaseUnitPrice: number | null,
): number | null {
  if (avgSaleUnitPrice == null || purchaseUnitPrice == null) return null
  if (!Number.isFinite(purchaseUnitPrice)) return null
  return round2(avgSaleUnitPrice - purchaseUnitPrice)
}

export function formatMenuProductCostDraft(value: number | null): string {
  if (value == null) return ''
  return String(value).replace('.', ',')
}

/** Aankoop per stuk × verkocht (regeltotaal). */
export function salesReportPurchaseLineTotal(
  purchaseUnitPrice: number | null,
  quantity: number,
): number | null {
  if (purchaseUnitPrice == null || !(quantity > 0)) return null
  return round2(purchaseUnitPrice * quantity)
}

/** Marge per stuk × verkocht (regeltotaal). */
export function salesReportMarginLineTotal(
  marginPerUnit: number | null,
  quantity: number,
): number | null {
  if (marginPerUnit == null || !(quantity > 0)) return null
  return round2(marginPerUnit * quantity)
}

/** Winst = brutoverkopen − (aankoop per stuk × verkocht). */
export function salesReportProfitLineTotal(
  grossIncl: number,
  purchaseUnitPrice: number | null,
  quantity: number,
): number | null {
  const purchase = salesReportPurchaseLineTotal(purchaseUnitPrice, quantity)
  if (purchase == null) return null
  return round2(grossIncl - purchase)
}

export function salesReportProfitForProductRow(
  row: Pick<
    {
      label: string
      grossIncl: number
      profitGrossIncl?: number
      profitQuantity?: number
      purchaseUnitPrice: number | null
      quantity: number
    },
    | 'label'
    | 'grossIncl'
    | 'profitGrossIncl'
    | 'profitQuantity'
    | 'purchaseUnitPrice'
    | 'quantity'
  >,
): number | null {
  if (isJetonSaleItemName(row.label)) return null
  if (row.profitGrossIncl != null && row.profitQuantity != null) {
    if (!(row.profitQuantity > 0) || !(row.profitGrossIncl > 0)) return null
    return salesReportProfitLineTotal(
      row.profitGrossIncl,
      row.purchaseUnitPrice,
      row.profitQuantity,
    )
  }
  return salesReportProfitLineTotal(
    row.grossIncl,
    row.purchaseUnitPrice,
    row.quantity,
  )
}

export function sumSalesReportProfitTotal(
  rows: Pick<
    {
      label: string
      grossIncl: number
      profitGrossIncl?: number
      profitQuantity?: number
      purchaseUnitPrice: number | null
      quantity: number
    },
    | 'label'
    | 'grossIncl'
    | 'profitGrossIncl'
    | 'profitQuantity'
    | 'purchaseUnitPrice'
    | 'quantity'
  >[],
): number | null {
  let sum = 0
  let any = false
  for (const row of rows) {
    const p = salesReportProfitForProductRow(row)
    if (p != null) {
      sum += p
      any = true
    }
  }
  return any ? round2(sum) : null
}

export function sumSalesReportPurchaseAndMarginTotals(
  rows: Pick<
    { purchaseUnitPrice: number | null; marginPerUnit: number | null; quantity: number },
    'purchaseUnitPrice' | 'marginPerUnit' | 'quantity'
  >[],
): { purchaseTotal: number | null; marginTotal: number | null } {
  let purchaseSum = 0
  let marginSum = 0
  let anyPurchase = false
  let anyMargin = false
  for (const row of rows) {
    const pt = salesReportPurchaseLineTotal(row.purchaseUnitPrice, row.quantity)
    if (pt != null) {
      purchaseSum += pt
      anyPurchase = true
    }
    const mt = salesReportMarginLineTotal(row.marginPerUnit, row.quantity)
    if (mt != null) {
      marginSum += mt
      anyMargin = true
    }
  }
  return {
    purchaseTotal: anyPurchase ? round2(purchaseSum) : null,
    marginTotal: anyMargin ? round2(marginSum) : null,
  }
}