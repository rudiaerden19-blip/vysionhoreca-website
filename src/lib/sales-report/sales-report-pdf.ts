/** Layout-hulp (unit tests); productie-PDF loopt via html2pdf in de browser. */

/** Berekent rijhoogte en lettergrootte zodat alles op één A4-landscape past. */
export function salesReportPdfLayout(
  rowCount: number,
  vatRows: number,
  paymentRows: number,
  pageHeight: number,
  headerBlock: number,
  margin: number,
): { fontSize: number; rowHeight: number; scale: number } {
  const bottomReserve =
    margin +
    (vatRows > 0 ? 18 + vatRows * 12 + 16 : 0) +
    (paymentRows > 0 ? 18 + paymentRows * 12 + 22 : 0)
  const available = pageHeight - margin - headerBlock - bottomReserve
  let fontSize = 9
  let rowHeight = 15
  const dataRows = rowCount + 1
  while (dataRows * rowHeight > available && (fontSize > 5.5 || rowHeight > 8)) {
    if (rowHeight > 8) rowHeight -= 1
    else fontSize = Math.max(5.5, fontSize - 0.5)
    rowHeight = Math.max(8, Math.round(fontSize + 5))
  }
  const natural = dataRows * rowHeight
  const scale = natural > available && available > 0 ? available / natural : 1
  return { fontSize, rowHeight, scale }
}