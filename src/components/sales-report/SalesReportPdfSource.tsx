import type { ReactNode } from 'react'
import { formatSalesReportEuro } from '@/lib/sales-report/format'
import type { SalesReportPayload } from '@/lib/sales-report/types'

type Props = {
  data: SalesReportPayload
  title: string
  periodLabel: string
  vatLabel: string
  labels: {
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
}

const cellStyle = {
  border: '1px solid #e5e7eb',
  padding: '4px 6px',
  fontSize: '10px',
  verticalAlign: 'top' as const,
}

export function SalesReportPdfSource({ data, title, periodLabel, vatLabel, labels }: Props) {
  const euro = (n: number | null | undefined) =>
    n != null ? formatSalesReportEuro(n) : '—'

  return (
    <div
      className="bg-white text-[#111827]"
      style={{ width: '1040px', padding: '12px', fontFamily: 'Helvetica, Arial, sans-serif' }}
    >
      <h1 style={{ fontSize: '16px', margin: '0 0 4px', fontWeight: 700 }}>{title}</h1>
      <p style={{ fontSize: '10px', margin: '0 0 12px', color: '#374151' }}>
        {periodLabel} · {vatLabel}
      </p>

      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ background: '#4f46e5', color: '#fff' }}>
            {[
              labels.product,
              labels.sales,
              labels.gross,
              labels.net,
              labels.catalogUnit,
              labels.avgUnit,
              labels.purchaseUnit,
              labels.marginUnit,
              labels.quantity,
            ].map((h) => (
              <th
                key={h}
                style={{
                  ...cellStyle,
                  borderColor: '#4338ca',
                  textAlign: h === labels.product ? 'left' : 'right',
                  fontWeight: 600,
                }}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row) => (
            <tr key={row.key}>
              <td style={cellStyle}>{row.label}</td>
              <td style={{ ...cellStyle, textAlign: 'right' }}>{euro(row.salesIncl)}</td>
              <td style={{ ...cellStyle, textAlign: 'right' }}>{euro(row.grossIncl)}</td>
              <td style={{ ...cellStyle, textAlign: 'right' }}>{euro(row.netExcl)}</td>
              <td style={{ ...cellStyle, textAlign: 'right' }}>{euro(row.catalogUnitPrice)}</td>
              <td style={{ ...cellStyle, textAlign: 'right' }}>{euro(row.avgSaleUnitPrice)}</td>
              <td style={{ ...cellStyle, textAlign: 'right' }}>{euro(row.purchaseUnitPrice)}</td>
              <td style={{ ...cellStyle, textAlign: 'right' }}>{euro(row.marginPerUnit)}</td>
              <td style={{ ...cellStyle, textAlign: 'right' }}>{row.quantity}</td>
            </tr>
          ))}
          <tr style={{ background: '#eef2ff', fontWeight: 700 }}>
            <td style={cellStyle}>{data.totals.label}</td>
            <td style={{ ...cellStyle, textAlign: 'right' }}>{euro(data.totals.salesIncl)}</td>
            <td style={{ ...cellStyle, textAlign: 'right' }}>{euro(data.totals.grossIncl)}</td>
            <td style={{ ...cellStyle, textAlign: 'right' }}>{euro(data.totals.netExcl)}</td>
            <td style={cellStyle} />
            <td style={cellStyle} />
            <td style={cellStyle} />
            <td style={cellStyle} />
            <td style={{ ...cellStyle, textAlign: 'right' }}>{data.totals.quantity}</td>
          </tr>
        </tbody>
      </table>

      {data.vatSubtotals.length > 0 ? (
        <PdfSection title={labels.vatSection}>
          <table style={{ width: '320px', borderCollapse: 'collapse', marginTop: '6px' }}>
            <thead>
              <tr style={{ background: '#f3f4f6' }}>
                <th style={cellStyle}>{labels.vatRate}</th>
                <th style={{ ...cellStyle, textAlign: 'right' }}>{labels.gross}</th>
                <th style={{ ...cellStyle, textAlign: 'right' }}>{labels.net}</th>
                <th style={{ ...cellStyle, textAlign: 'right' }}>{labels.quantity}</th>
              </tr>
            </thead>
            <tbody>
              {data.vatSubtotals.map((v) => (
                <tr key={v.vatRate}>
                  <td style={cellStyle}>{v.vatRate}%</td>
                  <td style={{ ...cellStyle, textAlign: 'right' }}>{euro(v.grossIncl)}</td>
                  <td style={{ ...cellStyle, textAlign: 'right' }}>{euro(v.netExcl)}</td>
                  <td style={{ ...cellStyle, textAlign: 'right' }}>{v.quantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </PdfSection>
      ) : null}

      {data.paymentSummary.lines.length > 0 ? (
        <PdfSection title={labels.paymentsSection}>
          <table style={{ width: '280px', borderCollapse: 'collapse', marginTop: '6px' }}>
            <thead>
              <tr style={{ background: '#f3f4f6' }}>
                <th style={cellStyle}>{labels.paymentMethod}</th>
                <th style={{ ...cellStyle, textAlign: 'right' }}>{labels.paymentOrders}</th>
                <th style={{ ...cellStyle, textAlign: 'right' }}>{labels.paymentAmount}</th>
              </tr>
            </thead>
            <tbody>
              {data.paymentSummary.lines.map((line) => (
                <tr key={line.key}>
                  <td style={cellStyle}>{line.label}</td>
                  <td style={{ ...cellStyle, textAlign: 'right' }}>{line.orderCount}</td>
                  <td style={{ ...cellStyle, textAlign: 'right' }}>{euro(line.amountIncl)}</td>
                </tr>
              ))}
              <tr style={{ background: '#eef2ff', fontWeight: 700 }}>
                <td style={cellStyle}>Totaal</td>
                <td style={{ ...cellStyle, textAlign: 'right' }}>{data.paymentSummary.orderCount}</td>
                <td style={{ ...cellStyle, textAlign: 'right' }}>
                  {euro(data.paymentSummary.totalIncl)}
                </td>
              </tr>
            </tbody>
          </table>
        </PdfSection>
      ) : null}
    </div>
  )
}

function PdfSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ marginTop: '14px', pageBreakInside: 'avoid' as const }}>
      <div style={{ fontSize: '11px', fontWeight: 600, color: '#374151' }}>{title}</div>
      {children}
    </div>
  )
}