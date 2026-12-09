import { createServerSupabaseClient, isSupabaseConfigured } from '@/lib/supabase-server'
import { auditAllTenantsZReports } from '@/lib/z-report-audit'

/** Alleen met `RUN_LIVE_Z_REPORT_AUDIT=1` + Supabase keys (zie `npm run audit:z-reports`). */
function canRunLiveZReportAudit(): boolean {
  if (process.env.RUN_LIVE_Z_REPORT_AUDIT !== '1') return false
  return isSupabaseConfigured()
}

const describeLive = canRunLiveZReportAudit() ? describe : describe.skip

describeLive('z-report-audit live (productie DB)', () => {
  it('audit mei/juni 2026 alle tenants — output JSON', async () => {
    const client = createServerSupabaseClient()
    const report = await auditAllTenantsZReports(client, ['2026-05', '2026-06'])
    // eslint-disable-next-line no-console
    console.log('\n=== Z-RAPPORT AUDIT ===\n', JSON.stringify(report, null, 2))
    expect(report.tenantCount).toBeGreaterThan(0)
  }, 600000)
})