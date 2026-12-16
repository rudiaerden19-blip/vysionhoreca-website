import { buildSalesReportPdfBlob, type SalesReportPdfLabels } from '@/lib/sales-report/sales-report-jspdf'
import type { SalesReportPayload } from '@/lib/sales-report/types'

export type { SalesReportPdfLabels }

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

/** PDF uit payload (jsPDF, geen DOM/html2canvas). */
export async function downloadSalesReportPdf(
  data: SalesReportPayload,
  filename: string,
  title: string,
  vatLabel: string,
  labels: SalesReportPdfLabels,
): Promise<void> {
  const blob = await buildSalesReportPdfBlob(data, title, vatLabel, labels)
  triggerBlobDownload(blob, filename)
}

export function salesReportPdfFilename(from: string, to: string): string {
  const period = from === to ? from : `${from}-${to}`
  return `vysion-verkooprapport-${period}.pdf`
}