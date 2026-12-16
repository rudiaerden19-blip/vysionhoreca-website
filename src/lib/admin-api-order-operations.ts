import { supabase } from './supabase'
import type { SupabaseClient } from '@supabase/supabase-js'
import { addDaysToBelgiumYMD, getBelgiumDateString } from './belgium-date-bounds'
import {
  businessDayForOrder,
  fetchOpeningHoursForTenant,
  getTenantBusinessDayBounds,
  orderReportDateForShift,
  type ShiftReportClose,
} from './tenant-business-day'
import {
  distributeOrderPaymentForZRaport,
  isWebshopOrder,
  orderCountsTowardRevenueAndZReport,
  shopMustHideUnpaidOnlineWebshopOrder,
  type Order,
} from './admin-api-order-helpers'
import {
  fetchTenantFiscalOpeningHours,
  resolveOrderReportDateForZ,
  resolveTenantFiscalDay,
} from '@/lib/lagoon-fiscal-day'
import { isTheLagoonTenant } from '@/lib/lagoon-kitchen-screen'
import { resolveTenantBtwPercentage } from '@/lib/lagoon-vat'
import { fetchZReportVatContextFromSupabase } from './z-report-vat-context'
import {
  buildZReportDayAmountsFromOrders,
  zReportDayHashPayload,
} from './z-report-day-builder'
import {
  shouldKeepOwnerEveningCloseTotals,
  zReportOwnerEveningCloseEnabled,
} from './z-report-owner-close'

// =====================================================
// ORDERS / BESTELLINGEN — types & pure helpers: `./admin-api-order-helpers`
// =====================================================

/** PostgREST/Supabase cap (~1000 rows per request zonder range): analytics moet alle rijen binnen het venster ophalen. */
const ORDERS_ANALYTICS_PAGE_SIZE = 1000
const ORDERS_ANALYTICS_MAX_PAGES = 500

const ANALYTICS_ORDER_STATUS_EXCLUDE =
  '("cancelled","rejected","CANCELLED","REJECTED")'as const

/**
 * Haalt alle orders voor tenant binnen [startUTC, endUTC] op (stabiele sortering voor range-paginatie).
 * Gebruikt voor maandrapport en Z-herberekening — voorkomt stilzwijgend afsnijden na 1000 orders.
 */
export type ForEachOrdersInCreatedAtRangeOptions = {
  /** Parallelle pagina’s (aggregatie moet commutatief zijn). Verkooprapport: 5. */
  concurrentPages?: number
}

async function fetchOrdersPageInCreatedAtRange(
  client: SupabaseClient,
  tenantSlug: string,
  startUTC: string,
  endUTC: string,
  selectColumns: string,
  rangeFrom: number,
): Promise<Record<string, unknown>[]> {
  const { data, error } = await client
    .from('orders')
    .select(selectColumns)
    .eq('tenant_slug', tenantSlug)
    .gte('created_at', startUTC)
    .lte('created_at', endUTC)
    .not('status', 'in', ANALYTICS_ORDER_STATUS_EXCLUDE)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })
    .range(rangeFrom, rangeFrom + ORDERS_ANALYTICS_PAGE_SIZE - 1)

  if (error) {
    console.error('fetchOrdersPageInCreatedAtRange:', error)
    return []
  }
  return (data || []) as unknown as Record<string, unknown>[]
}

/** Pagina bonnen binnen het venster; geen alles-in-geheugen array. */
export async function forEachOrdersInCreatedAtRange(
  client: SupabaseClient,
  tenantSlug: string,
  startUTC: string,
  endUTC: string,
  selectColumns: string,
  onPage: (chunk: Record<string, unknown>[]) => void | Promise<void>,
  options?: ForEachOrdersInCreatedAtRangeOptions,
): Promise<void> {
  const concurrent = Math.max(1, Math.min(8, options?.concurrentPages ?? 1))

  if (concurrent === 1) {
    let from = 0
    for (let page = 0; page < ORDERS_ANALYTICS_MAX_PAGES; page++) {
      const chunk = await fetchOrdersPageInCreatedAtRange(
        client,
        tenantSlug,
        startUTC,
        endUTC,
        selectColumns,
        from,
      )
      if (chunk.length === 0) break
      await onPage(chunk)
      if (chunk.length < ORDERS_ANALYTICS_PAGE_SIZE) break
      from += ORDERS_ANALYTICS_PAGE_SIZE
    }
    return
  }

  let rangeFrom = 0
  for (let wave = 0; wave < ORDERS_ANALYTICS_MAX_PAGES; wave += concurrent) {
    const offsets = Array.from({ length: concurrent }, (_, i) => rangeFrom + i * ORDERS_ANALYTICS_PAGE_SIZE)
    const pages = await Promise.all(
      offsets.map((off) =>
        fetchOrdersPageInCreatedAtRange(
          client,
          tenantSlug,
          startUTC,
          endUTC,
          selectColumns,
          off,
        ),
      ),
    )

    let sawData = false
    for (const chunk of pages) {
      if (chunk.length === 0) continue
      sawData = true
      await onPage(chunk)
    }
    if (!sawData) break

    const last = pages[pages.length - 1]
    if (!last || last.length < ORDERS_ANALYTICS_PAGE_SIZE) break
    rangeFrom += concurrent * ORDERS_ANALYTICS_PAGE_SIZE
  }
}

export async function fetchAllOrdersInCreatedAtRange(
  client: SupabaseClient,
  tenantSlug: string,
  startUTC: string,
  endUTC: string,
  selectColumns: string,
  options?: ForEachOrdersInCreatedAtRangeOptions,
): Promise<Record<string, unknown>[]> {
  const all: Record<string, unknown>[] = []
  await forEachOrdersInCreatedAtRange(
    client,
    tenantSlug,
    startUTC,
    endUTC,
    selectColumns,
    (chunk) => {
      all.push(...chunk)
    },
    options,
  )
  return all
}

/** Nieuwste orders eerst; geen impliciete 1000-limiet (PostgREST). */
async function fetchAllTenantOrdersNewestFirst(
  tenantSlug: string,
  selectColumns: string
): Promise<Record<string, unknown>[]> {
  const all: Record<string, unknown>[] = []
  let from = 0
  for (let page = 0; page < ORDERS_ANALYTICS_MAX_PAGES; page++) {
    const { data, error } = await supabase
      .from('orders')
      .select(selectColumns)
      .eq('tenant_slug', tenantSlug)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + ORDERS_ANALYTICS_PAGE_SIZE - 1)

    if (error) {
      console.error('fetchAllTenantOrdersNewestFirst:', error)
      break
    }
    const chunk = (data || []) as unknown as Record<string, unknown>[]
    all.push(...chunk)
    if (chunk.length < ORDERS_ANALYTICS_PAGE_SIZE) break
    from += ORDERS_ANALYTICS_PAGE_SIZE
  }
  return all
}

async function fetchAllOrdersInCreatedAtRangeViaAdminDb(
  tenantSlug: string,
  startUTC: string,
  endUTC: string,
  selectColumns: string,
): Promise<Record<string, unknown>[]> {
  const { adminDb } = await import('./admin-db-client')
  const all: Record<string, unknown>[] = []
  let from = 0
  for (let page = 0; page < ORDERS_ANALYTICS_MAX_PAGES; page++) {
    const res = await adminDb.select<Record<string, unknown>[]>('orders', {
      tenantSlug,
      select: selectColumns,
      gte: { created_at: startUTC },
      lte: { created_at: endUTC },
      not: [['status', 'in', ANALYTICS_ORDER_STATUS_EXCLUDE]],
      order: { column: 'created_at', ascending: true },
      range: [from, from + ORDERS_ANALYTICS_PAGE_SIZE - 1],
    })
    if (!res.ok) {
      console.error('fetchAllOrdersInCreatedAtRangeViaAdminDb:', res.error)
      break
    }
    const chunk = Array.isArray(res.data) ? res.data : []
    all.push(...chunk)
    if (chunk.length < ORDERS_ANALYTICS_PAGE_SIZE) break
    from += ORDERS_ANALYTICS_PAGE_SIZE
  }
  return all
}

async function fetchAllTenantOrdersNewestFirstViaAdminDb(
  tenantSlug: string,
  selectColumns: string,
): Promise<Record<string, unknown>[]> {
  const { adminDb } = await import('./admin-db-client')
  const all: Record<string, unknown>[] = []
  let from = 0
  for (let page = 0; page < ORDERS_ANALYTICS_MAX_PAGES; page++) {
    const res = await adminDb.select<Record<string, unknown>[]>('orders', {
      tenantSlug,
      select: selectColumns,
      order: { column: 'created_at', ascending: false },
      range: [from, from + ORDERS_ANALYTICS_PAGE_SIZE - 1],
    })
    if (!res.ok) {
      console.error('fetchAllTenantOrdersNewestFirstViaAdminDb:', res.error)
      break
    }
    const chunk = Array.isArray(res.data) ? res.data : []
    all.push(...chunk)
    if (chunk.length < ORDERS_ANALYTICS_PAGE_SIZE) break
    from += ORDERS_ANALYTICS_PAGE_SIZE
  }
  return all
}

/** Client: Z-rapport / dagvenster — zelfde paginatie als server-side regenerateZReportForDate. */
export async function fetchAllTenantOrdersInCreatedAtRange(
  tenantSlug: string,
  startUTC: string,
  endUTC: string,
  selectColumns: string,
  options?: ForEachOrdersInCreatedAtRangeOptions,
): Promise<Record<string, unknown>[]> {
  if (typeof window !== 'undefined') {
    const { OMZET_OVERVIEW_ORDER_COLS } = await import('@/lib/omzet-payments-table')
    if (selectColumns === OMZET_OVERVIEW_ORDER_COLS) {
      const { fetchOmzetOverviewOrders } = await import('@/lib/omzet-overview-orders')
      return fetchOmzetOverviewOrders(tenantSlug, startUTC, endUTC, options)
    }
    return fetchAllOrdersInCreatedAtRangeViaAdminDb(
      tenantSlug,
      startUTC,
      endUTC,
      selectColumns,
    )
  }
  return fetchAllOrdersInCreatedAtRange(
    supabase,
    tenantSlug,
    startUTC,
    endUTC,
    selectColumns,
    options,
  )
}

export async function fetchAllTenantOrdersForDashboard(
  tenantSlug: string,
): Promise<Record<string, unknown>[]> {
  if (typeof window !== 'undefined') {
    return fetchAllTenantOrdersNewestFirstViaAdminDb(tenantSlug, '*')
  }
  return fetchAllTenantOrdersNewestFirst(tenantSlug, '*')
}

/** Omzet-overzicht: beperkt venster (sneller dan volledige tabel). */
export async function fetchTenantOrdersForOmzetOverview(
  tenantSlug: string,
  startUTC: string,
  endUTC: string,
): Promise<Record<string, unknown>[]> {
  const { OMZET_OVERVIEW_ORDER_COLS } = await import('@/lib/omzet-payments-table')
  return fetchAllTenantOrdersInCreatedAtRange(
    tenantSlug,
    startUTC,
    endUTC,
    OMZET_OVERVIEW_ORDER_COLS,
  )
}

/** Rapporten-UI: alle orders (nieuwste eerst), zonder 3000-limiet. */
export async function fetchAllOrdersForRapporten(
  tenantSlug: string,
): Promise<Record<string, unknown>[]> {
  const cols =
    'id,order_number,status,payment_status,payment_method,order_type,total,subtotal,tax,discount_amount,created_at,customer_name,customer_email,items'
  if (typeof window !== 'undefined') {
    return fetchAllTenantOrdersNewestFirstViaAdminDb(tenantSlug, cols)
  }
  return fetchAllTenantOrdersNewestFirst(tenantSlug, cols)
}

export async function getOrders(tenantSlug: string, status?: string, dateFrom?: string, dateTo?: string): Promise<Order[]> {
  let query = supabase
    .from('orders')
    .select('*')
    .eq('tenant_slug', tenantSlug)
    .order('created_at', { ascending: false })
  
  if (status && status !== 'all') {
    if (status === 'active') {
      query = query.not('status', 'in', '("completed","cancelled","rejected")')
    } else {
      query = query.eq('status', status)
    }
  }

  // Archief: filter op datumbereik
  if (dateFrom) query = query.gte('created_at', dateFrom)
  if (dateTo) query = query.lte('created_at', dateTo)

  const limit = dateFrom ? 500 : 100
  const { data, error } = await query.limit(limit)
  
  if (error) {
    console.error('Error fetching orders:', error)
    return []
  }
  return (data || []).filter((o) => !shopMustHideUnpaidOnlineWebshopOrder(o))
}

export async function getOrderWithItems(tenantSlug: string, orderId: string): Promise<Order | null> {
  const { data: order, error } = await supabase
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .eq('tenant_slug', tenantSlug)
    .single()
  
  if (error || !order) {
    console.error('Error fetching order:', error)
    return null
  }
  
  const { data: items } = await supabase
    .from('order_items')
    .select('*')
    .eq('order_id', orderId)
  
  return { ...order, items: items || [] }
}

export async function updateOrderStatus(
  tenantSlug: string,
  id: string,
  status: Order['status'],
  rejectionReason?: string,
  rejectionNotes?: string,
  opts?: { skipZReportSync?: boolean },
): Promise<boolean> {
  if (!supabase) {
    console.error('Supabase not configured')
    return false
  }
  
  const updateData: Record<string, unknown> = { status }
  
  // Add rejection fields if provided
  if (rejectionReason) {
    updateData.rejection_reason = rejectionReason
  }
  if (rejectionNotes) {
    updateData.rejection_notes = rejectionNotes
  }
  
  console.log('Updating order status:', tenantSlug, id, status)
  
  const { data: updated, error } = await supabase
    .from('orders')
    .update(updateData)
    .eq('id', id)
    .eq('tenant_slug', tenantSlug)
    .select('created_at')
  
  if (error) {
    console.error('Error updating order status:', JSON.stringify(error, null, 2))
    console.error('Error code:', error.code)
    console.error('Error message:', error.message)
    console.error('Error details:', error.details)
    return false
  }
  if (!updated?.length) {
    console.warn('updateOrderStatus: geen rij bijgewerkt (verkeerde tenant of id?)')
    return false
  }
  console.log('Order status updated successfully')

  const s = String(status).toLowerCase()
  if (
    !opts?.skipZReportSync &&
    ['completed', 'confirmed', 'preparing', 'ready', 'delivered', 'rejected', 'cancelled'].includes(
      s,
    )
  ) {
    await syncZReportAfterOrder(tenantSlug, updated[0].created_at as string)
  }

  return true
}

// Helper functie om hash te genereren (werkt in Node.js en browser)
async function generateSimpleHash(input: string): Promise<string> {
  try {
    // Probeer Web Crypto API (werkt in moderne Node.js en browsers)
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoder = new TextEncoder()
      const dataBuffer = encoder.encode(input)
      const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer)
      const hashArray = Array.from(new Uint8Array(hashBuffer))
      return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
    }
  } catch (e) {
    console.warn('crypto.subtle niet beschikbaar, gebruik fallback hash')
  }
  
  // Fallback: simpele hash voor als crypto.subtle niet werkt
  let hash = 0
  for (let i = 0; i < input.length; i++) {
    const char = input.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash = hash & hash
  }
  return Math.abs(hash).toString(16).padStart(16, '0')
}

/**
 * Herbereken en upsert één Z-rapportdag (fiscale dag België).
 * Gebruikt door kassa, bevestigingen, Stripe-webhook (server client).
 */
export async function regenerateZReportForDate(
  client: SupabaseClient,
  tenantSlug: string,
  date: string,
  opts?: { cascade?: boolean },
): Promise<void> {
  console.log(`regenerateZReportForDate: Start voor ${tenantSlug} op ${date}`)

  try {
    const hours = await fetchTenantFiscalOpeningHours(client, tenantSlug)
    const bounds = getTenantBusinessDayBounds(date, hours)
    const prevDate = addDaysToBelgiumYMD(date, -1)
    const nextDate = addDaysToBelgiumYMD(date, 1)

    const { data: shiftRows } = await client
      .from('z_reports')
      .select('report_date, is_closed, closed_at, manual_total, owner_cash, owner_card, owner_takeaway_incl, owner_dinein_incl, owner_dinein_drinks_incl')
      .eq('tenant_slug', tenantSlug)
      .in('report_date', [prevDate, date, nextDate])

    const shifts: ShiftReportClose[] = (shiftRows ?? []).map((row) => ({
      reportDate: String(row.report_date),
      closedAt: row.is_closed === true ? (row.closed_at ? String(row.closed_at) : null) : null,
    }))
    const selfRow = (shiftRows ?? []).find((row) => String(row.report_date) === date)

    let endUTC = bounds.endUTC
    const selfShift = shifts.find((s) => s.reportDate === date)
    const extendUntil = selfShift ? selfShift.closedAt ?? new Date().toISOString() : bounds.endUTC
    if (new Date(extendUntil).getTime() > new Date(endUTC).getTime()) endUTC = extendUntil

    console.log(`regenerateZReportForDate: Query van ${bounds.startUTC} tot ${endUTC} (shift, niet middernacht)`)

    const ordersRaw = await fetchAllOrdersInCreatedAtRange(
      client,
      tenantSlug,
      bounds.startUTC,
      endUTC,
      'id, total, payment_method, payment_split_cash, payment_split_card, order_type, status, payment_status, items, created_at'
    )

    const orders = (ordersRaw as unknown as Order[]).filter((o) => {
      const created = String(o.created_at || '')
      const reportDate = resolveOrderReportDateForZ(tenantSlug, created, hours, shifts)
      return reportDate === date
    })

    console.log(`regenerateZReportForDate: ${ordersRaw?.length || 0} orders in venster`)

    const { data: settings } = await client
      .from('tenant_settings')
      .select('btw_percentage, business_name, address, btw_number')
      .eq('tenant_slug', tenantSlug)
      .single()

    const { data: ownerSetting } = await client
      .from('tenant_settings')
      .select('z_report_owner_evening_close')
      .eq('tenant_slug', tenantSlug)
      .maybeSingle()

    if (zReportOwnerEveningCloseEnabled(ownerSetting?.z_report_owner_evening_close)) {
      const { data: existingOwnerRow } = await client
        .from('z_reports')
        .select(
          'owner_cash, owner_card, owner_takeaway_incl, owner_dinein_incl, owner_dinein_drinks_incl',
        )
        .eq('tenant_slug', tenantSlug)
        .eq('report_date', date)
        .maybeSingle()

      if (shouldKeepOwnerEveningCloseTotals(true, existingOwnerRow)) {
        console.log(
          `regenerateZReportForDate: skip ${tenantSlug} ${date} — avondtelling van de zaak behouden`,
        )
        return
      }
    }

    const btwPercentage = resolveTenantBtwPercentage(tenantSlug, settings?.btw_percentage, 6)
    const vatContext = await fetchZReportVatContextFromSupabase(client, tenantSlug)

    const amounts = buildZReportDayAmountsFromOrders(
      orders,
      btwPercentage,
      vatContext,
      undefined,
      tenantSlug,
    )

    const manualTotal = Number(selfRow?.manual_total) || 0
    const ownerFilled =
      Number(selfRow?.owner_cash) > 0 ||
      Number(selfRow?.owner_card) > 0 ||
      Number(selfRow?.owner_takeaway_incl) > 0 ||
      Number(selfRow?.owner_dinein_incl) > 0 ||
      Number(selfRow?.owner_dinein_drinks_incl) > 0
    if (amounts.orderCount === 0 && manualTotal <= 0 && !ownerFilled) {
      if (selfRow) {
        await client.from('z_reports').delete().eq('tenant_slug', tenantSlug).eq('report_date', date)
        console.log(`regenerateZReportForDate: lege Z verwijderd ${tenantSlug} ${date} (hoort bij de open shift)`)
      }
      if (opts?.cascade !== false) {
        await regenerateZReportForDate(client, tenantSlug, prevDate, { cascade: false })
      }
      return
    }

    const reportHash = await generateSimpleHash(
      zReportDayHashPayload(tenantSlug, date, amounts),
    )

    const upsertPayload = {
      tenant_slug: tenantSlug,
      report_date: date,
      order_count: amounts.orderCount,
      subtotal: amounts.subtotalExcl,
      tax_low: amounts.tax_low,
      tax_mid: amounts.tax_mid,
      tax_high: amounts.tax_high,
      total: amounts.orderTotalIncl,
      cash_payments: amounts.cashPayments,
      card_payments: amounts.cardPayments,
      online_payments: amounts.onlinePayments,
      btw_percentage: btwPercentage,
      business_name: settings?.business_name,
      business_address: settings?.address,
      btw_number: settings?.btw_number,
      order_ids: amounts.orderIds,
      report_hash: reportHash,
      generated_at: new Date().toISOString(),
    }

    console.log(
      `regenerateZReportForDate: Upsert ${tenantSlug} ${date}: ${amounts.orderCount} bonnen, €${amounts.orderTotalIncl.toFixed(2)}`,
    )

    const { error: upsertError } = await client
      .from('z_reports')
      .upsert(upsertPayload, {
        onConflict: 'tenant_slug,report_date',
        ignoreDuplicates: false,
      })

    if (upsertError) {
      console.error('regenerateZReportForDate: Fout bij upsert:', upsertError)

      await client.from('z_reports').delete().eq('tenant_slug', tenantSlug).eq('report_date', date)

      const { error: insertError } = await client.from('z_reports').insert(upsertPayload)

      if (insertError) {
        console.error('regenerateZReportForDate: Fallback insert ook gefaald:', insertError)
        return
      }
    }

    console.log(
      `Z-rapport bijgewerkt voor ${tenantSlug} op ${date}: ${amounts.orderCount} bestellingen, €${amounts.orderTotalIncl.toFixed(2)}`,
    )

    if (opts?.cascade !== false) {
      await regenerateZReportForDate(client, tenantSlug, nextDate, { cascade: false })
    }
  } catch (error) {
    console.error('regenerateZReportForDate: Onverwachte fout:', error)
  }
}

/** Datum van de lopende shift voor een bon. Middernacht knipt die shift niet. */
export async function resolveShiftReportDate(
  client: SupabaseClient,
  tenantSlug: string,
  createdAt: string,
): Promise<string> {
  const hours = await fetchTenantFiscalOpeningHours(client, tenantSlug)
  if (isTheLagoonTenant(tenantSlug)) {
    return (
      resolveTenantFiscalDay(tenantSlug, createdAt, hours) ??
      getBelgiumDateString(new Date(createdAt))
    )
  }
  const clock = businessDayForOrder(createdAt, hours) ?? getBelgiumDateString(new Date(createdAt))
  const prevDate = addDaysToBelgiumYMD(clock, -1)
  const { data } = await client
    .from('z_reports')
    .select('report_date, is_closed, closed_at')
    .eq('tenant_slug', tenantSlug)
    .in('report_date', [prevDate, clock])
  const shifts: ShiftReportClose[] = (data ?? []).map((row) => ({
    reportDate: String(row.report_date),
    closedAt: row.is_closed === true ? (row.closed_at ? String(row.closed_at) : null) : null,
  }))
  return orderReportDateForShift(createdAt, hours, shifts) ?? clock
}

function ymdToUtcMs(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

/**
 * Verplaats alle bonnen van één fiscale dag naar een andere (created_at ± offset).
 * Herberekent z_reports voor bron- en doeldatum.
 */
export async function moveFiscalDaySales(
  client: SupabaseClient,
  tenantSlug: string,
  fromDate: string,
  toDate: string,
): Promise<{ movedCount: number; fromDate: string; toDate: string }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    throw new Error('fromDate en toDate moeten YYYY-MM-DD zijn')
  }
  if (fromDate === toDate) {
    throw new Error('Bron- en doeldatum moeten verschillen')
  }

  const hours = await fetchTenantFiscalOpeningHours(client, tenantSlug)
  const fromBounds = getTenantBusinessDayBounds(fromDate, hours)
  const offsetMs = ymdToUtcMs(toDate) - ymdToUtcMs(fromDate)
  const fromStartMs = new Date(fromBounds.startUTC).getTime()
  const fromEndMs = new Date(fromBounds.endUTC).getTime()

  const ordersRaw = await fetchAllOrdersInCreatedAtRange(
    client,
    tenantSlug,
    fromBounds.startUTC,
    fromBounds.endUTC,
    'id, created_at, completed_at',
  )

  for (const row of ordersRaw) {
    const id = String(row.id)
    const createdMs = new Date(String(row.created_at)).getTime()
    const patch: { created_at: string; updated_at: string; completed_at?: string } = {
      created_at: new Date(createdMs + offsetMs).toISOString(),
      updated_at: new Date().toISOString(),
    }
    if (row.completed_at) {
      const completedMs = new Date(String(row.completed_at)).getTime()
      if (completedMs >= fromStartMs && completedMs <= fromEndMs) {
        patch.completed_at = new Date(completedMs + offsetMs).toISOString()
      }
    }
    const { error } = await client.from('orders').update(patch).eq('id', id).eq('tenant_slug', tenantSlug)
    if (error) {
      throw new Error(`Order ${id} verplaatsen mislukt: ${error.message}`)
    }
  }

  await regenerateZReportForDate(client, tenantSlug, fromDate)
  await regenerateZReportForDate(client, tenantSlug, toDate)

  return { movedCount: ordersRaw.length, fromDate, toDate }
}

// AUTOMATISCH: Update Z-rapport voor een specifieke dag (browser Supabase)
async function autoUpdateZReport(tenantSlug: string, date: string): Promise<void> {
  if (!supabase) {
    console.error('autoUpdateZReport: Supabase niet beschikbaar')
    return
  }
  await regenerateZReportForDate(supabase, tenantSlug, date)
}

/** Herbereken opgeslagen Z-rapportdag (fiscale werkdag) na order — kassa, bevestiging, weigeren, … */
export async function syncZReportAfterOrder(tenantSlug: string, orderCreatedAt: string): Promise<void> {
  if (!supabase) {
    await autoUpdateZReport(tenantSlug, getBelgiumDateString(new Date(orderCreatedAt)))
    return
  }
  const hours = await fetchTenantFiscalOpeningHours(supabase, tenantSlug)
  const dayYmd =
    resolveTenantFiscalDay(tenantSlug, orderCreatedAt, hours) ??
    getBelgiumDateString(new Date(orderCreatedAt))
  await autoUpdateZReport(tenantSlug, dayYmd)
}

// Confirm order (goedkeuren)
export async function confirmOrder(tenantSlug: string, id: string): Promise<boolean> {
  if (!supabase) return false
  
  const { data: updated, error } = await supabase
    .from('orders')
    .update({
      status: 'confirmed',
      confirmed_at: new Date().toISOString()
    })
    .eq('id', id)
    .eq('tenant_slug', tenantSlug)
    .select('created_at')
  
  if (error) {
    console.error('Error confirming order:', error)
    return false
  }
  if (!updated?.length) {
    console.warn('confirmOrder: geen rij bijgewerkt')
    return false
  }

  await syncZReportAfterOrder(tenantSlug, updated[0].created_at as string)

  return true
}

/**
 * Webshop: goedkeuren → confirmed — payment_status niet aanpassen (cash).
 * Online: Stripe-webhook zet `paid`— telt dan al in rapporten vóór bevestiging.
 * Rapportage gebruikt orderCountsTowardRevenueAndZReport (confirmed+ of paid).
 */
export async function approveWebshopOrder(tenantSlug: string, id: string): Promise<boolean> {
  if (!supabase) return false

  const { data: order, error: fetchError } = await supabase
    .from('orders')
    .select('tenant_slug, created_at, payment_status, order_type, status')
    .eq('id', id)
    .eq('tenant_slug', tenantSlug)
    .single()

  if (fetchError || !order) {
    console.error('approveWebshopOrder: order niet gevonden', fetchError)
    return false
  }

  if (!isWebshopOrder(order)) {
    console.warn('approveWebshopOrder: geen webshop-order')
    return false
  }

  const st = (order.status || '').toLowerCase()
  if (st === 'rejected' || st === 'cancelled' || st === 'completed') {
    return false
  }

  const updates: Record<string, unknown> = {
    status: 'confirmed',
    confirmed_at: new Date().toISOString(),
  }

  const { data: updated, error } = await supabase
    .from('orders')
    .update(updates)
    .eq('id', id)
    .eq('tenant_slug', tenantSlug)
    .select('id')

  if (error) {
    console.error('approveWebshopOrder:', error)
    return false
  }
  if (!updated?.length) {
    console.warn('approveWebshopOrder: geen rij bijgewerkt')
    return false
  }

  await syncZReportAfterOrder(tenantSlug, order.created_at as string)
  return true
}

/**
 * Webshop: definitief afgerond (na keuken / Afronden-knop).
 * `paid`voor online betaalmethode alleen als webhook dat al zette; nooit pending→paid voor online.
 * Cash bij afhaal: bij afronden nog pending → markeer paid (ontvangen bij afhalen).
 */
export async function completeWebshopOrder(
  tenantSlug: string,
  id: string,
  opts?: { skipZReportSync?: boolean },
): Promise<boolean> {
  if (!supabase) return false

  const { data: order, error: fetchError } = await supabase
    .from('orders')
    .select('tenant_slug, created_at, payment_status, order_type, status, payment_method')
    .eq('id', id)
    .eq('tenant_slug', tenantSlug)
    .single()

  if (fetchError || !order) {
    console.error('completeWebshopOrder: order niet gevonden', fetchError)
    return false
  }

  if (!isWebshopOrder(order)) {
    console.warn('completeWebshopOrder: geen webshop-order')
    return false
  }

  const st = (order.status || '').toLowerCase()
  if (st === 'rejected' || st === 'cancelled' || st === 'completed') {
    return false
  }

  const updates: Record<string, unknown> = {
    status: 'completed',
    completed_at: new Date().toISOString(),
  }

  const ps = (order.payment_status || '').toLowerCase()
  const pm = (order.payment_method || '').toLowerCase()
  if (ps === 'pending' && pm === 'cash') {
    updates.payment_status = 'paid'
  }

  const { data: updated, error } = await supabase
    .from('orders')
    .update(updates)
    .eq('id', id)
    .eq('tenant_slug', tenantSlug)
    .select('id')

  if (error) {
    console.error('completeWebshopOrder:', error)
    return false
  }
  if (!updated?.length) {
    console.warn('completeWebshopOrder: geen rij bijgewerkt')
    return false
  }

  if (!opts?.skipZReportSync) {
    await syncZReportAfterOrder(tenantSlug, order.created_at as string)
  }
  return true
}

// Reject order (weigeren)
export async function rejectOrder(
  tenantSlug: string,
  id: string,
  reason: string,
  notes?: string
): Promise<boolean> {
  if (!supabase) return false
  
  const { data: updated, error } = await supabase
    .from('orders')
    .update({ 
      status: 'rejected',
      rejection_reason: reason,
      rejection_notes: notes || null,
      rejected_at: new Date().toISOString()
    })
    .eq('id', id)
    .eq('tenant_slug', tenantSlug)
    .select('created_at')
  
  if (error) {
    console.error('Error rejecting order:', error)
    return false
  }
  if (!updated?.length) {
    console.warn('rejectOrder: geen rij bijgewerkt')
    return false
  }
  await syncZReportAfterOrder(tenantSlug, updated[0].created_at as string)
  return true
}
