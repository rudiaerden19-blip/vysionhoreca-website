import { salesReportJetonPiecesFromEuro } from '@/lib/sales-report/jeton-pieces-simple'

describe('salesReportJetonPiecesFromEuro', () => {
  it('deelt jeton-omzet door 3', () => {
    expect(salesReportJetonPiecesFromEuro(14913.5)).toBe(4971)
    expect(salesReportJetonPiecesFromEuro(50)).toBe(16)
    expect(salesReportJetonPiecesFromEuro(0)).toBe(0)
  })
})