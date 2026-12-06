/** Belgische retail-BTW-keuzes op het verkoop-margeblad (niet kassa-fiscaal). */
export const RETAIL_MARGIN_BTW_OPTIONS = [0, 6, 12, 21] as const

export type RetailMarginBtwOption = (typeof RETAIL_MARGIN_BTW_OPTIONS)[number]

export type RetailMarginProductRow = {
  id: string
  name: string
  price: number
  cost_price: number | null
  category_id: string | null
  retail_margin_btw_percentage: number | null
  effective_margin_btw: number
}

export function normalizeRetailMarginBtw(raw: unknown, fallback = 21): RetailMarginBtwOption {
  if (raw == null || raw === '') {
    return RETAIL_MARGIN_BTW_OPTIONS.includes(fallback as RetailMarginBtwOption)
      ? (fallback as RetailMarginBtwOption)
      : 21
  }
  const n = typeof raw === 'number' ? raw : Number(raw)
  if (n === 0 || n === 6 || n === 12 || n === 21) return n
  return RETAIL_MARGIN_BTW_OPTIONS.includes(fallback as RetailMarginBtwOption)
    ? (fallback as RetailMarginBtwOption)
    : 21
}

/** Winst per stuk: verkoop − aankoop (beide incl. typische winkelprijzen). */
export function retailMarginFromPrices(
  saleIncl: number,
  costIncl: number | null | undefined,
  vatPercent: number,
): { profitIncl: number | null; profitExcl: number | null } {
  if (costIncl == null || !Number.isFinite(costIncl)) {
    return { profitIncl: null, profitExcl: null }
  }
  const sale = Math.round(Math.max(0, saleIncl) * 100) / 100
  const cost = Math.round(Math.max(0, costIncl) * 100) / 100
  const profitIncl = Math.round((sale - cost) * 100) / 100
  const rate = Math.max(0, vatPercent) / 100
  const divisor = 1 + rate
  const profitExcl =
    divisor > 0
      ? Math.round((sale / divisor - cost / divisor) * 100) / 100
      : profitIncl
  return { profitIncl, profitExcl }
}

/** Parse aankoopprijs uit het margeveld (komma of punt). */
export function parseRetailMarginCostInput(raw: string): number | null {
  const trimmed = raw.trim().replace(',', '.')
  if (!trimmed) return null
  const n = Number(trimmed)
  if (!Number.isFinite(n)) return null
  return Math.round(Math.max(0, n) * 100) / 100
}