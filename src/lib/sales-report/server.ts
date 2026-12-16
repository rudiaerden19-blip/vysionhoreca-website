import type { SupabaseClient } from '@supabase/supabase-js'
import { forEachSalesReportOrders } from '@/lib/sales-report/fetch-orders'
import { getTenantBusinessDayBounds } from '@/lib/tenant-business-day'
import { fetchTenantFiscalOpeningHours } from '@/lib/lagoon-fiscal-day'
import { resolveTenantBtwPercentage } from '@/lib/lagoon-vat'
import { fetchZReportVatContextFromSupabase } from '@/lib/z-report-vat-context'
import {
  createSalesReportAccumulator,
  type SalesReportCategoryRow,
  type SalesReportProductRow,
} from '@/lib/sales-report/aggregate'
import type { SalesReportPayload, SalesReportQuery } from '@/lib/sales-report/types'
import {
  salesReportMarginLineTotal,
  salesReportPurchaseLineTotal,
  sumSalesReportPurchaseAndMarginTotals,
} from '@/lib/sales-report/product-cost'
import { loadSalesReportProductsViaSql } from '@/lib/sales-report/load-products-sql'
import {
  enrichSalesReportPaymentSummaryJeton,
  salesReportJetonDenominationsFromSettings,
} from '@/lib/sales-report/payment-jeton-display'

/** PostgREST-pagina’s parallel; zelfde resultaat als sequentieel. */
const SALES_REPORT_ORDER_PAGE_CONCURRENCY = 8

async function fetchTenantSettingsForSalesReport(
  client: SupabaseClient,
  tenantSlug: string,
): Promise<{
  data: {
    btw_percentage?: number
    business_name?: string
    kassa_jeton_black_cents?: number
    kassa_jeton_white_cents?: number
  } | null
}> {
  const full = await client
    .from('tenant_settings')
    .select(
      'btw_percentage, business_name, kassa_jeton_black_cents, kassa_jeton_white_cents',
    )
    .eq('tenant_slug', tenantSlug)
    .maybeSingle()
  if (!full.error) return { data: full.data as typeof full.data }
  const msg = full.error.message?.toLowerCase() ?? ''
  if (!msg.includes('column') && !msg.includes('schema cache')) return { data: null }
  const basic = await client
    .from('tenant_settings')
    .select('btw_percentage, business_name')
    .eq('tenant_slug', tenantSlug)
    .maybeSingle()
  return { data: basic.data as typeof basic.data }
}

async function fetchMenuProducts(
  client: SupabaseClient,
  tenantSlug: string,
): Promise<SalesReportProductRow[]> {
  const { data, error } = await client
    .from('menu_products')
    .select('id, name, price, cost_price, category_id')
    .eq('tenant_slug', tenantSlug)
  if (error) {
    console.error('sales-report products:', error.message)
    return []
  }
  return (data ?? []).map((row) => ({
    id: String(row.id),
    name: String(row.name ?? ''),
    price: Number(row.price) || 0,
    cost_price: row.cost_price != null ? Number(row.cost_price) : null,
    category_id: row.category_id ? String(row.category_id) : null,
  }))
}

async function fetchMenuCategories(
  client: SupabaseClient,
  tenantSlug: string,
): Promise<SalesReportCategoryRow[]> {
  const { data, error } = await client
    .from('menu_categories')
    .select('id, name')
    .eq('tenant_slug', tenantSlug)
  if (error) {
    console.error('sales-report categories:', error.message)
    return []
  }
  return (data ?? []).map((row) => ({
    id: String(row.id),
    name: String(row.name ?? 'Diversen'),
  }))
}

export async function loadSalesReportPayload(
  client: SupabaseClient,
  tenantSlug: string,
  query: SalesReportQuery,
): Promise<SalesReportPayload> {
  const [hours, products, categories, settingsResult, vatCtx] = await Promise.all([
    fetchTenantFiscalOpeningHours(client, tenantSlug),
    fetchMenuProducts(client, tenantSlug),
    fetchMenuCategories(client, tenantSlug),
    fetchTenantSettingsForSalesReport(client, tenantSlug),
    fetchZReportVatContextFromSupabase(client, tenantSlug),
  ])

  const start = getTenantBusinessDayBounds(query.from, hours).startUTC
  const end = getTenantBusinessDayBounds(query.to, hours).endUTC

  const settingsData = settingsResult.data

  const defaultBtw = resolveTenantBtwPercentage(
    tenantSlug,
    settingsData?.btw_percentage,
    6,
  )

  const finishPayload = (payload: SalesReportPayload): SalesReportPayload => {
    const denoms = salesReportJetonDenominationsFromSettings(
      settingsData?.kassa_jeton_black_cents,
      settingsData?.kassa_jeton_white_cents,
    )
    const enriched = {
      ...payload,
      paymentSummary: enrichSalesReportPaymentSummaryJeton(
        payload.paymentSummary,
        denoms,
      ),
    }
    const businessName = settingsData?.business_name?.trim()
    if (!businessName) return enriched
    return { ...enriched, meta: { ...enriched.meta, businessName } }
  }

  const sqlPayload = await loadSalesReportProductsViaSql(
    client,
    tenantSlug,
    start,
    end,
    query,
    products,
    categories,
    defaultBtw,
  )
  if (sqlPayload) {
    return finishPayload(sqlPayload)
  }

  const jetonDenoms = salesReportJetonDenominationsFromSettings(
    settingsData?.kassa_jeton_black_cents,
    settingsData?.kassa_jeton_white_cents,
  )

  const acc = createSalesReportAccumulator(
    products,
    categories,
    tenantSlug,
    hours,
    query,
    defaultBtw,
    vatCtx,
    jetonDenoms,
  )

  await forEachSalesReportOrders(
    client,
    tenantSlug,
    start,
    end,
    (order) => acc.ingestOrder(order),
    { concurrentPages: SALES_REPORT_ORDER_PAGE_CONCURRENCY },
  )

  return finishPayload(acc.finalize())
}

export async function updateSalesReportProductCostPrice(
  client: SupabaseClient,
  tenantSlug: string,
  productId: string,
  costPrice: number | null,
): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await client
    .from('menu_products')
    .update({ cost_price: costPrice })
    .eq('id', productId)
    .eq('tenant_slug', tenantSlug)
    .select('id')
    .maybeSingle()

  if (error) return { ok: false, error: error.message }
  if (!data) return { ok: false, error: 'Product niet gevonden voor deze zaak' }
  return { ok: true }
}

export function salesReportCsv(payload: SalesReportPayload, dimension: string): string {
  const header = [
    'Periode',
    'Groep',
    'Verkoop',
    'Brutoverkopen',
    'Nettoverkopen',
    'Verkocht',
    'Verkoop/stuk catalogus',
    'Verkoop/stuk gemiddeld',
    'Aankoop/stuk',
    'Aankoop totaal',
    'Winst/stuk',
    'Winst totaal',
  ]
  const lines = [header.join(';')]
  const marginPurchaseSums = sumSalesReportPurchaseAndMarginTotals(payload.rows)
  for (const row of [...payload.rows, payload.totals]) {
    const isTotalsRow = row === payload.totals
    const purchaseLineTotal = isTotalsRow
      ? marginPurchaseSums.purchaseTotal
      : salesReportPurchaseLineTotal(row.purchaseUnitPrice, row.quantity)
    const marginLineTotal = isTotalsRow
      ? marginPurchaseSums.marginTotal
      : salesReportMarginLineTotal(row.marginPerUnit, row.quantity)
    lines.push(
      [
        row.periodKey ?? '',
        row.label,
        row.salesIncl.toFixed(2).replace('.', ','),
        row.grossIncl.toFixed(2).replace('.', ','),
        row.netExcl.toFixed(2).replace('.', ','),
        String(row.quantity),
        row.catalogUnitPrice != null ? row.catalogUnitPrice.toFixed(2).replace('.', ',') : '',
        row.avgSaleUnitPrice != null ? row.avgSaleUnitPrice.toFixed(2).replace('.', ',') : '',
        row.purchaseUnitPrice != null ? row.purchaseUnitPrice.toFixed(2).replace('.', ',') : '',
        purchaseLineTotal != null ? purchaseLineTotal.toFixed(2).replace('.', ',') : '',
        row.marginPerUnit != null ? row.marginPerUnit.toFixed(2).replace('.', ',') : '',
        marginLineTotal != null ? marginLineTotal.toFixed(2).replace('.', ',') : '',
      ].join(';'),
    )
  }
  lines.push('')
  lines.push(`Dimensie;${dimension}`)
  lines.push(`Periode;${payload.meta.from} – ${payload.meta.to}`)
  lines.push('BTW-subtotalen')
  lines.push('Tarief;Bruto incl.;Netto excl.;Verkocht')
  for (const v of payload.vatSubtotals) {
    lines.push(
      [
        `${v.vatRate}%`,
        v.grossIncl.toFixed(2).replace('.', ','),
        v.netExcl.toFixed(2).replace('.', ','),
        String(v.quantity),
      ].join(';'),
    )
  }
  return `\ufeff${lines.join('\n')}`
}