import { formatSalesReportEuro } from '@/lib/sales-report/format'
import type { SalesReportMoneyRow, SalesReportPayload } from '@/lib/sales-report/types'

export type SalesReportPdfLabels = {
  product: string
  sales: string
  gross: string
  net: string
  catalogUnit: string
  avgUnit: string
  purchaseUnit: string
  marginUnit: string
  quantity: string
  vatSection: string
  vatRate: string
  paymentsSection: string
  paymentMethod: string
  paymentOrders: string
  paymentAmount: string
}

function euroCell(n: number | null | undefined): string {
  if (n == null) return '—'
  return formatSalesReportEuro(n).replace(/\u00a0/g, ' ')
}

function fitText(doc: import('jspdf').jsPDF, text: string, maxW: number): string {
  const raw = text.replace(/\s+/g, ' ').trim() || '—'
  if (doc.getTextWidth(raw) <= maxW) return raw
  let s = raw
  while (s.length > 1 && doc.getTextWidth(`${s}…`) > maxW) s = s.slice(0, -1)
  return `${s}…`
}

type Col = {
  title: string
  w: number
  align: 'left' | 'right'
  cell: (row: SalesReportMoneyRow) => string
}

function buildCols(labels: SalesReportPdfLabels): Col[] {
  return [
    { title: labels.product, w: 52, align: 'left', cell: (r) => r.label },
    { title: labels.sales, w: 22, align: 'right', cell: (r) => euroCell(r.salesIncl) },
    { title: labels.gross, w: 22, align: 'right', cell: (r) => euroCell(r.grossIncl) },
    { title: labels.net, w: 22, align: 'right', cell: (r) => euroCell(r.netExcl) },
    { title: labels.catalogUnit, w: 20, align: 'right', cell: (r) => euroCell(r.catalogUnitPrice) },
    { title: labels.avgUnit, w: 20, align: 'right', cell: (r) => euroCell(r.avgSaleUnitPrice) },
    { title: labels.purchaseUnit, w: 20, align: 'right', cell: (r) => euroCell(r.purchaseUnitPrice) },
    { title: labels.marginUnit, w: 20, align: 'right', cell: (r) => euroCell(r.marginPerUnit) },
    { title: labels.quantity, w: 16, align: 'right', cell: (r) => String(r.quantity) },
  ]
}

export async function buildSalesReportPdfBlob(
  data: SalesReportPayload,
  title: string,
  vatLabel: string,
  labels: SalesReportPdfLabels,
): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const margin = 8
  const left = margin
  const bottom = pageH - margin
  const cols = buildCols(labels)
  const tableW = cols.reduce((s, c) => s + c.w, 0)

  let y = margin

  const ensureSpace = (need: number) => {
    if (y + need > bottom) {
      doc.addPage()
      y = margin
    }
  }

  const business = data.meta.businessName?.trim() || ''
  const period =
    data.meta.from === data.meta.to ? data.meta.from : `${data.meta.from} – ${data.meta.to}`

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text('VYSION – Verkooprapport', left, y)
  y += 5.5
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  const sub = [business, `Periode ${period}`, title, vatLabel].filter(Boolean).join('   ·   ')
  doc.text(fitText(doc, sub, pageW - margin * 2), left, y)
  y += 7

  const rowH = 5
  const headerH = 5.5

  const drawTableHeader = () => {
    ensureSpace(headerH + 2)
    doc.setFillColor(79, 70, 229)
    doc.rect(left, y - 3.5, tableW, headerH, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.5)
    doc.setTextColor(255, 255, 255)
    let x = left
    for (const col of cols) {
      const t = fitText(doc, col.title, col.w - 2)
      if (col.align === 'right') doc.text(t, x + col.w - 1, y, { align: 'right' })
      else doc.text(t, x + 1, y)
      x += col.w
    }
    doc.setTextColor(17, 24, 39)
    y += headerH
  }

  const drawMoneyRow = (row: SalesReportMoneyRow, bold: boolean) => {
    ensureSpace(rowH + 1)
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(6.5)
    let x = left
    for (const col of cols) {
      const raw = col.cell(row)
      const t = col.align === 'left' ? fitText(doc, raw, col.w - 2) : raw
      if (col.align === 'right') doc.text(t, x + col.w - 1, y, { align: 'right' })
      else doc.text(t, x + 1, y)
      x += col.w
    }
    y += rowH
    doc.setDrawColor(229, 231, 235)
    doc.line(left, y - 1.5, left + tableW, y - 1.5)
  }

  drawTableHeader()
  for (const row of data.rows) {
    if (y + rowH > bottom) {
      doc.addPage()
      y = margin
      drawTableHeader()
    }
    drawMoneyRow(row, false)
  }
  drawMoneyRow(data.totals, true)

  if (data.vatSubtotals.length > 0) {
    y += 4
    ensureSpace(10)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.text(labels.vatSection, left, y)
    y += 4
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    for (const v of data.vatSubtotals) {
      ensureSpace(5)
      doc.text(
        `${labels.vatRate} ${v.vatRate}%   ${labels.gross} ${euroCell(v.grossIncl)}   ${labels.net} ${euroCell(v.netExcl)}   ${labels.quantity} ${v.quantity}`,
        left,
        y,
      )
      y += 4
    }
  }

  if (data.paymentSummary.lines.length > 0) {
    y += 3
    ensureSpace(10)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.text(labels.paymentsSection, left, y)
    y += 4
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    for (const line of data.paymentSummary.lines) {
      ensureSpace(5)
      doc.text(
        `${line.label}   ${labels.paymentOrders} ${line.orderCount}   ${labels.paymentAmount} ${euroCell(line.amountIncl)}`,
        left,
        y,
      )
      y += 4
    }
    ensureSpace(5)
    doc.setFont('helvetica', 'bold')
    doc.text(
      `Totaal   ${labels.paymentOrders} ${data.paymentSummary.orderCount}   ${labels.paymentAmount} ${euroCell(data.paymentSummary.totalIncl)}`,
      left,
      y,
    )
  }

  return doc.output('blob')
}