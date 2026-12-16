import { salesReportPdfLayout } from '@/lib/sales-report/sales-report-pdf'

describe('sales-report pdf layout', () => {
  it('verkleint rijen voor veel producten op één pagina', () => {
    const a4LandscapeHeight = 595.28
    const many = salesReportPdfLayout(40, 4, 3, a4LandscapeHeight, 46, 18)
    const few = salesReportPdfLayout(5, 4, 3, a4LandscapeHeight, 46, 18)
    expect(many.rowHeight).toBeLessThanOrEqual(few.rowHeight)
    expect(many.fontSize).toBeLessThanOrEqual(few.fontSize)
  })
})