/** PDF uit DOM van het reeds geladen rapport (geen server-roundtrip). */
export async function downloadSalesReportPdfFromElement(
  element: HTMLElement,
  filename: string,
): Promise<void> {
  const html2pdf = (await import('html2pdf.js')).default

  await html2pdf()
    .set({
      margin: [8, 8, 8, 8] as [number, number, number, number],
      filename,
      image: { type: 'jpeg' as const, quality: 0.92 },
      html2canvas: { scale: 1.15, useCORS: true, letterRendering: true },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' as const },
    })
    .from(element)
    .save()
}

export function salesReportPdfFilename(from: string, to: string): string {
  const period = from === to ? from : `${from}-${to}`
  return `vysion-verkooprapport-${period}.pdf`
}