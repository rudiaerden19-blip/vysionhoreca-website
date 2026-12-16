/**
 * Verkooprapport / maandomzet: fysieke jetons = bonbedrag (€) ÷ 3.
 * Vaste €3-stuk (Lagoon zwarte jeton) — geen wit/zwart-mix in rapporten.
 */
export function salesReportJetonPiecesFromEuro(totalEuro: number): number {
  const cents = Math.round((Number(totalEuro) || 0) * 100)
  if (!Number.isFinite(cents) || cents <= 0) return 0
  return Math.floor(cents / 300)
}