import type { SalesReportPayload } from '@/lib/sales-report/types'
import { formatSalesReportEuro } from '@/lib/sales-report/format'

export type SalesReportPdfMeta = {
  businessName: string
  periodLabel: string
  vatLabel: string
  dimensionLabel: string
}

type PdfColumn = {
  title: string
  width: number
  align: 'left' | 'right'
  cell: (row: SalesReportPayload['rows'][number]) => string
  total: string
}

function pdfEuro(amount: number | null | undefined): string {
  if (amount == null) return '—'
  return formatSalesReportEuro(amount).replace('€ ', '€')
}

function buildColumns(payload: SalesReportPayload, productsMode: boolean): PdfColumn[] {
  if (productsMode) {
    return [
      {
        title: 'Product',
        width: 0,
        align: 'left',
        cell: (r) => r.label,
        total: payload.totals.label,
      },
      {
        title: 'Bruto',
        width: 0,
        align: 'right',
        cell: (r) => pdfEuro(r.grossIncl),
        total: pdfEuro(payload.totals.grossIncl),
      },
      {
        title: 'Netto excl.',
        width: 0,
        align: 'right',
        cell: (r) => pdfEuro(r.netExcl),
        total: pdfEuro(payload.totals.netExcl),
      },
      {
        title: 'Cat./st',
        width: 0,
        align: 'right',
        cell: (r) => pdfEuro(r.catalogUnitPrice),
        total: '—',
      },
      {
        title: 'Gem./st',
        width: 0,
        align: 'right',
        cell: (r) => pdfEuro(r.avgSaleUnitPrice),
        total: '—',
      },
      {
        title: 'Aankoop',
        width: 0,
        align: 'right',
        cell: (r) => pdfEuro(r.purchaseUnitPrice),
        total: '—',
      },
      {
        title: 'Marge',
        width: 0,
        align: 'right',
        cell: (r) => pdfEuro(r.marginPerUnit),
        total: '—',
      },
      {
        title: 'Stuks',
        width: 0,
        align: 'right',
        cell: (r) => String(r.quantity),
        total: String(payload.totals.quantity),
      },
    ]
  }

  return [
    {
      title: 'Groep',
      width: 0,
      align: 'left',
      cell: (r) => r.label,
      total: payload.totals.label,
    },
    {
      title: 'Bruto',
      width: 0,
      align: 'right',
      cell: (r) => pdfEuro(r.grossIncl),
      total: pdfEuro(payload.totals.grossIncl),
    },
    {
      title: 'Netto excl.',
      width: 0,
      align: 'right',
      cell: (r) => pdfEuro(r.netExcl),
      total: pdfEuro(payload.totals.netExcl),
    },
    {
      title: 'Stuks',
      width: 0,
      align: 'right',
      cell: (r) => String(r.quantity),
      total: String(payload.totals.quantity),
    },
  ]
}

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

export async function renderSalesReportPdf(
  payload: SalesReportPayload,
  meta: SalesReportPdfMeta,
  productsMode: boolean,
): Promise<Buffer> {
  const { default: PDFDocument } = await import('pdfkit')
  const rows = payload.rows
  const columns = buildColumns(payload, productsMode)
  const vatRows = payload.vatSubtotals.length
  const paymentRows = payload.paymentSummary.lines.length

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0 })
    const chunks: Buffer[] = []
    doc.on('data', (chunk: Buffer) => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)

    const margin = 18
    const tableWidth = doc.page.width - margin * 2
    const padX = 3
    const headerBlock = 46
    const layout = salesReportPdfLayout(
      rows.length,
      vatRows,
      paymentRows,
      doc.page.height,
      headerBlock,
      margin,
    )
    let { fontSize, rowHeight } = layout
    const padY = Math.max(1, (rowHeight - fontSize) / 2)

    const measureWidths = () => {
      return columns.map((column) => {
        const texts = [column.title, column.total, ...rows.map((row) => column.cell(row))]
        doc.font('Helvetica-Bold').fontSize(fontSize)
        const widest = texts.reduce((max, text) => Math.max(max, doc.widthOfString(text || '')), 0)
        return Math.ceil(widest + padX * 2)
      })
    }

    let widths = measureWidths()
    let used = widths.reduce((s, w) => s + w, 0)
    while (used > tableWidth && fontSize > 5.5) {
      fontSize = Math.max(5.5, fontSize - 0.5)
      widths = measureWidths()
      used = widths.reduce((s, w) => s + w, 0)
    }
    if (used > tableWidth) {
      const scale = tableWidth / used
      widths = widths.map((w) => w * scale)
    } else {
      const spare = tableWidth - used
      widths = widths.map((w, i) => (i === 0 ? w + spare * 0.45 : w + (spare * 0.55) / (widths.length - 1)))
    }
    for (let i = 0; i < columns.length; i += 1) columns[i].width = widths[i]

    const drawCell = (
      text: string,
      x: number,
      y: number,
      width: number,
      align: 'left' | 'right',
      bold: boolean,
      color: string,
      height: number,
    ) => {
      const yBefore = doc.y
      doc.save()
      doc.rect(x, y, width, height).clip()
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(fontSize).fillColor(color)
      doc.text(text, x + padX, y + padY, {
        width: Math.max(4, width - padX * 2),
        align,
        lineBreak: false,
        ellipsis: true,
      })
      doc.restore()
      doc.y = yBefore
    }

    const drawHeader = (y: number, height: number) => {
      doc.rect(margin, y, tableWidth, height).fill('#4f46e5')
      let x = margin
      for (const column of columns) {
        drawCell(column.title, x, y, column.width, column.align, true, '#ffffff', height)
        x += column.width
      }
      return y + height
    }

    doc.fillColor('#111827').font('Helvetica-Bold').fontSize(14).text('VYSION – Verkooprapport', margin, margin, {
      lineBreak: false,
    })
    doc.fillColor('#374151').font('Helvetica').fontSize(9)
    const sub = [
      meta.businessName,
      `Periode ${meta.periodLabel}`,
      meta.dimensionLabel,
      meta.vatLabel,
    ].join('   ·   ')
    doc.text(sub, margin, margin + 18, { width: tableWidth, lineBreak: false, ellipsis: true })

    let y = margin + headerBlock
    const effRowHeight = rowHeight * layout.scale
    y = drawHeader(y, effRowHeight)

    rows.forEach((row, index) => {
      doc.rect(margin, y, tableWidth, effRowHeight).fill(index % 2 === 0 ? '#f9fafb' : '#ffffff')
      doc
        .moveTo(margin, y + effRowHeight)
        .lineTo(margin + tableWidth, y + effRowHeight)
        .strokeColor('#e5e7eb')
        .lineWidth(0.35)
        .stroke()
      let x = margin
      for (const column of columns) {
        drawCell(column.cell(row), x, y, column.width, column.align, false, '#111827', effRowHeight)
        x += column.width
      }
      y += effRowHeight
    })

    doc.rect(margin, y, tableWidth, effRowHeight).fill('#eef2ff')
    let x = margin
    for (const column of columns) {
      drawCell(column.total, x, y, column.width, column.align, true, '#312e81', effRowHeight)
      x += column.width
    }
    y += effRowHeight + 10

    if (vatRows > 0) {
      doc.fillColor('#374151').font('Helvetica-Bold').fontSize(fontSize + 0.5).text('Subtotaal per BTW-tarief', margin, y, {
        lineBreak: false,
      })
      y += fontSize + 6
      const vatCols = [
        { title: 'Tarief', w: 50 },
        { title: 'Bruto', w: 90 },
        { title: 'Netto excl.', w: 90 },
        { title: 'Stuks', w: 48 },
      ]
      const vatTableW = vatCols.reduce((s, c) => s + c.w, 0)
      doc.rect(margin, y, vatTableW, effRowHeight).fill('#f3f4f6')
      let vx = margin
      for (const col of vatCols) {
        drawCell(col.title, vx, y, col.w, col.title === 'Tarief' ? 'left' : 'right', true, '#374151', effRowHeight)
        vx += col.w
      }
      y += effRowHeight
      for (const v of payload.vatSubtotals) {
        doc.rect(margin, y, vatTableW, effRowHeight).fill('#ffffff')
        vx = margin
        const cells = [`${v.vatRate}%`, pdfEuro(v.grossIncl), pdfEuro(v.netExcl), String(v.quantity)]
        for (let i = 0; i < vatCols.length; i += 1) {
          drawCell(cells[i], vx, y, vatCols[i].w, i === 0 ? 'left' : 'right', false, '#111827', effRowHeight)
          vx += vatCols[i].w
        }
        y += effRowHeight
      }
    }

    if (paymentRows > 0) {
      y += 8
      doc.fillColor('#374151').font('Helvetica-Bold').fontSize(fontSize + 0.5).text('Betalingen', margin, y, {
        lineBreak: false,
      })
      y += fontSize + 6
      const payCols = [
        { title: 'Methode', w: 120 },
        { title: 'Bonnen', w: 52 },
        { title: 'Bedrag', w: 90 },
      ]
      const payW = payCols.reduce((s, c) => s + c.w, 0)
      doc.rect(margin, y, payW, effRowHeight).fill('#f3f4f6')
      let px = margin
      for (const col of payCols) {
        drawCell(col.title, px, y, col.w, col.title === 'Methode' ? 'left' : 'right', true, '#374151', effRowHeight)
        px += col.w
      }
      y += effRowHeight
      for (const line of payload.paymentSummary.lines) {
        doc.rect(margin, y, payW, effRowHeight).fill('#ffffff')
        px = margin
        const cells = [line.label, String(line.orderCount), pdfEuro(line.amountIncl)]
        for (let i = 0; i < payCols.length; i += 1) {
          drawCell(cells[i], px, y, payCols[i].w, i === 0 ? 'left' : 'right', false, '#111827', effRowHeight)
          px += payCols[i].w
        }
        y += effRowHeight
      }
      doc.rect(margin, y, payW, effRowHeight).fill('#eef2ff')
      px = margin
      drawCell('Totaal', px, y, payCols[0].w, 'left', true, '#312e81', effRowHeight)
      px += payCols[0].w
      drawCell(String(payload.paymentSummary.orderCount), px, y, payCols[1].w, 'right', true, '#312e81', effRowHeight)
      px += payCols[1].w
      drawCell(pdfEuro(payload.paymentSummary.totalIncl), px, y, payCols[2].w, 'right', true, '#312e81', effRowHeight)
    }

    doc.end()
  })
}

export function salesReportPdfFilename(from: string, to: string): string {
  const period = from === to ? from : `${from}-${to}`
  return `vysion-verkooprapport-${period}.pdf`
}