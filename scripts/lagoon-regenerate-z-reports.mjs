/**
 * Herbereken opgeslagen Z-rapporten voor The Lagoon (na shift-fix).
 * npx tsx scripts/lagoon-regenerate-z-reports.mjs [fromYmd] [toYmd]
 */
import { readFileSync } from 'fs'
import { createClient } from '@supabase/supabase-js'
import { regenerateZReportForDate } from '../src/lib/admin-api-order-operations.ts'

function loadEnv() {
  return Object.fromEntries(
    readFileSync('.env.local', 'utf8')
      .split('\n')
      .filter((l) => l && !l.startsWith('#') && l.includes('='))
      .map((l) => {
        const i = l.indexOf('=')
        let v = l.slice(i + 1).trim()
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))
          v = v.slice(1, -1)
        return [l.slice(0, i).trim(), v]
      }),
  )
}

function addDay(ymd) {
  const [y, m, d] = ymd.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + 1))
  return t.toISOString().slice(0, 10)
}

async function main() {
  const from = process.argv[2] || '2026-11-16'
  const to = process.argv[3] || '2026-12-15'
  const env = loadEnv()
  const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY)
  const tenant = 'thelagoon'

  console.log('Herbereken Z voor', tenant, from, '->', to)
  for (let d = from; d <= to; d = addDay(d)) {
    await regenerateZReportForDate(sb, tenant, d, { cascade: false })
    const { data } = await sb
      .from('z_reports')
      .select('report_date, order_count, total')
      .eq('tenant_slug', tenant)
      .eq('report_date', d)
      .maybeSingle()
    if (data) {
      console.log(d, 'bonnen', data.order_count, 'EUR', Number(data.total).toFixed(2))
    } else {
      console.log(d, '(geen rij / lege dag)')
    }
  }
  console.log('Klaar.')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})