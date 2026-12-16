import type { SupabaseClient } from '@supabase/supabase-js'
import { forEachOrdersInCreatedAtRange } from '@/lib/admin-api-order-operations'
import type { Order } from '@/lib/admin-api-order-helpers'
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

const SALES_REPORT_ORDER_COLUMNS =
  'id, total, order_type, status, payment_status, payment_method, payment_split_cash, payment_split_card, items, created_at, kassa_staff_id'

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
  const hours = await fetchTenantFiscalOpeningHours(client, tenantSlug)
  const start = getTenantBusinessDayBounds(query.from, hours).startUTC
  const end = getTenantBusinessDayBounds(query.to, hours).endUTC

  const [products, categories, settings, vatCtx] = await Promise.all([
    fetchMenuProducts(client, tenantSlug),
    fetchMenuCategories(client, tenantSlug),
    client
      .from('tenant_settings')
      .select('btw_percentage, business_name')
      .eq('tenant_slug', tenantSlug)
      .maybeSingle(),
    fetchZReportVatContextFromSupabase(client, tenantSlug),
  ])

  const defaultBtw = resolveTenantBtwPercentage(
    tenantSlug,
    (settings.data as { btw_percentage?: number } | null)?.btw_percentage,
    6,
  )

  const acc = createSalesReportAccumulator(
    products,
    categories,
    tenantSlug,
    hours,
    query,
    defaultBtw,
    vatCtx,
  )

  await forEachOrdersInCreatedAtRange(
    client,
    tenantSlug,
    start,
    end,
    SALES_REPORT_ORDER_COLUMNS,
    (chunk) => {
      for (const raw of chunk) acc.ingestOrder(raw as unknown as Order)
    },
  )

  const payload = acc.finalize()
  const settingsRow = settings.data as { business_name?: string } | null
  const businessName = settingsRow?.business_name?.trim()
  if (!businessName) return payload
  return {
    ...payload,
    meta: { ...payload.meta, businessName },
  }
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
    'Marge/stuk',
  ]
  const lines = [header.join(';')]
  for (const row of [...payload.rows, payload.totals]) {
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
        row.marginPerUnit != null ? row.marginPerUnit.toFixed(2).replace('.', ',') : '',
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