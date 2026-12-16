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