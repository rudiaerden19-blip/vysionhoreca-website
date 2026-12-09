'use client'

import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { adminDb } from '@/lib/admin-db-client'
import {
  distributeOrderPaymentForZRaport,
  fetchAllTenantOrdersInCreatedAtRange,
  getOpeningHours,
  getTenantSettings,
  orderCountsTowardRevenueAndZReport,
  saveTenantSettings,
  type TenantSettings,
} from '@/lib/admin-api'
import {
  fetchZReportVatContextForTenant,
  type ZReportVatContext,
} from '@/lib/z-report-vat-context'
import {
  aggregateZReportVatForTenant,
  normalizeLagoonStoredZReportVat,
  resolveTenantBtwPercentage,
  sealZReportVatContextForTenant,
} from '@/lib/lagoon-vat'
import { isTheLagoonTenant } from '@/lib/lagoon-kitchen-screen'

// ─── Types ───────────────────────────────────────────────────────────────────
interface Order {
  id: string
  order_number: number
  status: string
  payment_status: string
  payment_method: string
  payment_split_cash?: number | null
  payment_split_card?: number | null
  order_type: string
  total: number
  subtotal: number
  tax: number
  discount_amount: number
  created_at: string
  customer_name: string | null
  customer_email: string | null
  items: { name: string; quantity: number; price: number; image_url?: string }[]
}

interface ZReport {
  id: string
  report_date: string
  order_count: number
  total: number
  cash_payments: number
  card_payments: number
  online_payments: number
  tax_low: number
  tax_mid: number
  tax_high: number
  generated_at: string
  business_name?: string
  is_closed?: boolean
  closed_at?: string | null
  owner_cash?: number | null
  owner_card?: number | null
  owner_takeaway_incl?: number | null
  owner_dinein_incl?: number | null
  owner_dinein_drinks_incl?: number | null
}

interface TenantInfo {
  business_name?: string
  address?: string
  postal_code?: string
  city?: string
  phone?: string
  country?: string
  btw_number?: string
  btw_percentage?: number
  website?: string
  z_report_owner_evening_close?: boolean
}

type Tab = 'xrapport' | 'zrapport' | 'boekhouding' | 'facturen'

// ─── Helpers ─────────────────────────────────────────────────────────────────
const NL_MONTHS = ['Januari','Februari','Maart','April','Mei','Juni','Juli','Augustus','September','Oktober','November','December']

function startOfDay(d: Date) { const r = new Date(d); r.setHours(0,0,0,0); return r }
function startOfMonth(d: Date) { return new Date(d.getFullYear(), d.getMonth(), 1) }
function fmt(n: number) { return `€${n.toFixed(2)}`}
function fmtDate(s: string) { const d = new Date(s); return `${d.getDate()} ${NL_MONTHS[d.getMonth()]}`}

/** JSONB kan als object of als string binnenkomen — anders crasht .forEach op productregels. */
const RAPPORT_ORDER_COLS =
  'id,order_number,status,payment_status,payment_method,order_type,total,subtotal,tax,discount_amount,created_at,customer_name,customer_email'

function mapRapportOrders(rows: Record<string, unknown>[]): Order[] {
  return rows.map((row) => ({
    ...row,
    items: parseOrderItems(row.items),
    discount_amount: Number(row.discount_amount) || 0,
    tax: Number(row.tax) || 0,
    subtotal: Number(row.subtotal) || 0,
    total: Number(row.total) || 0,
  })) as Order[]
}

function mergeRapportOrders(current: Order[], incoming: Order[]): Order[] {
  const map = new Map(current.map((order) => [order.id, order]))
  for (const row of incoming) {
    const prev = map.get(row.id)
    if (!prev) {
      map.set(row.id, row)
      continue
    }
    map.set(row.id, { ...prev, ...row, items: row.items?.length ? row.items : prev.items })
  }
  return Array.from(map.values())
}

function parseOrderItems(raw: unknown): Order['items'] {
  if (Array.isArray(raw)) return raw as Order['items']
  if (typeof raw === 'string') {
    try {
      const p = JSON.parse(raw)
      return Array.isArray(p) ? (p as Order['items']) : []
    } catch {
      return []
    }
  }
  return []
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function RapportenPage({ params }: { params: { tenant: string } }) {
  const tenant = params.tenant
  const [tab, setTab] = useState<Tab>('xrapport')
  const [orders, setOrders] = useState<Order[]>([])
  const [openingHours, setOpeningHours] = useState<Awaited<ReturnType<typeof getOpeningHours>>>([])
  const [zReports, setZReports] = useState<ZReport[]>([])
  const [loading, setLoading] = useState(true)
  const [tenantInfo, setTenantInfo] = useState<TenantInfo | null>(null)
  const [vatContext, setVatContext] = useState<ZReportVatContext | null>(null)

  // X/Z rapport state
  const [openingCash, setOpeningCash] = useState(0)
  const [closingCash, setClosingCash] = useState(0)
  const [showZConfirm, setShowZConfirm] = useState(false)
  const [zGenerating, setZGenerating] = useState(false)
  const openingCashPersistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Boekhouding state
  const [selectedZReports, setSelectedZReports] = useState<string[]>([])

  const schedulePersistOpeningCash = useCallback(
    (value: number) => {
      if (openingCashPersistTimerRef.current) clearTimeout(openingCashPersistTimerRef.current)
      openingCashPersistTimerRef.current = setTimeout(() => {
        openingCashPersistTimerRef.current = null
        void saveTenantSettings({ tenant_slug: tenant, report_register_opening_cash: value })
      }, 500)
    },
    [tenant]
  )

  useEffect(() => {
    return () => {
      if (openingCashPersistTimerRef.current) clearTimeout(openingCashPersistTimerRef.current)
    }
  }, [])

  const ordersRef = useRef<Order[]>([])
  const coveredRef = useRef<Array<{ start: number; end: number; items: boolean }>>([])
  const loadGenRef = useRef(0)

  const ensureOrders = useCallback(async (start: Date, end: Date, withItems: boolean) => {
    const startMs = start.getTime()
    const endMs = end.getTime()
    const hit = coveredRef.current.some((span) => span.start <= startMs && span.end >= endMs && (!withItems || span.items))
    if (hit) return ordersRef.current
    const rows = await fetchAllTenantOrdersInCreatedAtRange(
      tenant,
      start.toISOString(),
      end.toISOString(),
      withItems ? `${RAPPORT_ORDER_COLS},items` : RAPPORT_ORDER_COLS,
    )
    const merged = mergeRapportOrders(ordersRef.current, mapRapportOrders(rows))
    ordersRef.current = merged
    coveredRef.current.push({ start: startMs, end: endMs, items: withItems })
    setOrders(merged)
    return merged
  }, [tenant])

  const loadData = useCallback(async () => {
    const gen = ++loadGenRef.current
    setLoading(true)
    // z_reports gaat via /api/admin/db/read (na Phase 2-lockdown heeft de
    // anon-key geen SELECT meer op die tabel).
    const zSelectBase =
      'id, report_date, order_count, total, cash_payments, card_payments, online_payments, tax_low, tax_mid, tax_high, generated_at, business_name, is_closed, closed_at, owner_cash, owner_card, owner_takeaway_incl, owner_dinein_incl'
    const windowStart = startOfMonth(new Date())
    windowStart.setDate(windowStart.getDate() - 8)
    const windowEnd = new Date()
    windowEnd.setDate(windowEnd.getDate() + 2)
    const itemsStart = startOfDay(new Date())
    itemsStart.setDate(itemsStart.getDate() - 1)
    try {
      const [monthRows, zResultRaw, info, hours, vatCtx] = await Promise.all([
        fetchAllTenantOrdersInCreatedAtRange(tenant, windowStart.toISOString(), windowEnd.toISOString(), RAPPORT_ORDER_COLS),
        adminDb.select<Array<Record<string, unknown>>>('z_reports', {
          tenantSlug: tenant,
          select: `${zSelectBase}, owner_dinein_drinks_incl`,
          order: { column: 'report_date', ascending: false },
        }),
        getTenantSettings(tenant),
        getOpeningHours(tenant),
        fetchZReportVatContextForTenant(tenant).catch(() => null),
      ])
      if (gen !== loadGenRef.current) return
      let zResult = zResultRaw
      if (
        !zResult.ok &&
        /owner_dinein_drinks_incl|column .* does not exist|schema cache/i.test(zResult.error || '')
      ) {
        zResult = await adminDb.select<Array<Record<string, unknown>>>('z_reports', {
          tenantSlug: tenant,
          select: zSelectBase,
          order: { column: 'report_date', ascending: false },
        })
      }
      if (gen !== loadGenRef.current) return
      setOpeningHours(hours || [])
      const zData = zResult.ok && Array.isArray(zResult.data) ? zResult.data : null
      const loadedOrders = mapRapportOrders(monthRows)
      ordersRef.current = loadedOrders
      coveredRef.current = [
        { start: windowStart.getTime(), end: windowEnd.getTime(), items: false },
      ]
      setOrders(loadedOrders)
      setZReports(
        ((zData || []) as unknown as ZReport[]).map((row) => normalizeLagoonStoredZReportVat(tenant, row)),
      )
      setTenantInfo(info as TenantInfo)
      setVatContext(vatCtx ? sealZReportVatContextForTenant(tenant, vatCtx) : vatCtx)

      const settings = info as TenantSettings | null
      let opening = Number(settings?.report_register_opening_cash ?? 0)
      try {
        const lsKey = `rapportages_cash_${tenant}`
        const lsRaw = localStorage.getItem(lsKey)
        const lsVal = lsRaw != null ? parseFloat(lsRaw) : NaN
        // Eenmalige migratie van oude browser-only waarde naar tenant_settings
        if (opening === 0 && Number.isFinite(lsVal) && lsVal !== 0) {
          opening = lsVal
          await saveTenantSettings({ tenant_slug: tenant, report_register_opening_cash: lsVal })
        }
        localStorage.removeItem(lsKey)
        localStorage.removeItem(`rapportages_lastZ_${tenant}`)
      } catch {
        /* ignore */
      }
      if (gen !== loadGenRef.current) return
      setOpeningCash(opening)

      let lastZ = ''
      for (const row of zData || []) {
        const generated = String((row as { generated_at?: string }).generated_at || '')
        if (generated > lastZ) lastZ = generated
      }
      if (lastZ && new Date(lastZ) < windowStart) {
        const zFrom = new Date(lastZ)
        zFrom.setDate(zFrom.getDate() - 1)
        void ensureOrders(zFrom, windowEnd, false)
      }
      void fetchAllTenantOrdersInCreatedAtRange(
        tenant,
        itemsStart.toISOString(),
        windowEnd.toISOString(),
        `${RAPPORT_ORDER_COLS},items`,
      ).then((todayRows) => {
        if (gen !== loadGenRef.current) return
        const merged = mergeRapportOrders(ordersRef.current, mapRapportOrders(todayRows))
        ordersRef.current = merged
        coveredRef.current.push({ start: itemsStart.getTime(), end: windowEnd.getTime(), items: true })
        setOrders(merged)
      }).catch((err) => {
        console.error('Rapportages artikelen:', err)
      })
    } catch (err) {
      console.error('Rapportages laden:', err)
    } finally {
      if (gen === loadGenRef.current) setLoading(false)
    }
  }, [tenant, ensureOrders])

  useEffect(() => {
    void loadData()
  }, [loadData])

  /** Laatste Z-afsluiting: bron = z_reports (gedeeld), niet localStorage */
  const lastZGeneratedAt = useMemo(() => {
    if (!zReports.length) return null
    let max = ''
    for (const z of zReports) {
      const g = z.generated_at || ''
      if (g > max) max = g
    }
    return max || null
  }, [zReports])

  useEffect(() => {
    if (!supabase) return
    const ch = supabase
      .channel(`rapporten_tenant_settings_${tenant}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tenant_settings',
          filter: `tenant_slug=eq.${tenant}`,
        },
        (payload) => {
          const row = payload.new as { report_register_opening_cash?: number | string | null }
          const v = row?.report_register_opening_cash
          if (v === undefined || v === null || v === '') return
          const n = typeof v === 'number'? v : parseFloat(String(v))
          if (Number.isFinite(n)) setOpeningCash(n)
        }
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(ch).catch(() => {})
    }
  }, [tenant])

  // ── Order classification ── (gelijk aan admin-dashboard en Z-rapport)
  const isValidOrder = (o: Order) => orderCountsTowardRevenueAndZReport(o)

  const validOrders = useMemo(() => orders.filter(isValidOrder), [orders])

  // ── X-rapport data (sinds laatste Z) ──
  const xOrders = useMemo(() => {
    const from = lastZGeneratedAt ? new Date(lastZGeneratedAt) : startOfDay(new Date())
    return validOrders.filter(o => new Date(o.created_at) >= from)
  }, [validOrders, lastZGeneratedAt])

  const xVat = useMemo(
    () =>
      aggregateZReportVatForTenant(
        tenant,
        xOrders.map((o) => ({
          total: o.total,
          items: (o as { items?: unknown }).items,
          order_type: o.order_type,
        })),
        tenantInfo?.btw_percentage,
        vatContext,
      ),
    [xOrders, tenant, tenantInfo?.btw_percentage, vatContext],
  )

  const xData = useMemo(() => {
    const total = xOrders.reduce((s,o)=>s+o.total,0)
    let cash = 0
    let card = 0
    for (const o of xOrders) {
      const d = distributeOrderPaymentForZRaport(o)
      cash += d.cash
      card += d.card + d.online
    }
    const tax = xVat.totalTax
    const discounts = xOrders.reduce((s,o)=>s+(o.discount_amount||0),0)
    return { count:xOrders.length, total, cash, card, tax, discounts, expectedCash: openingCash+cash }
  }, [xOrders, openingCash, xVat.totalTax])

  // ── Z-rapport genereren ──
  const generateZReport = async () => {
    setZGenerating(true)
    if (openingCashPersistTimerRef.current) {
      clearTimeout(openingCashPersistTimerRef.current)
      openingCashPersistTimerRef.current = null
    }
    const now = new Date()
    const dateStr = now.toISOString().split('T')[0]
    const xFrom = lastZGeneratedAt ? new Date(lastZGeneratedAt) : startOfDay(now)
    const xTo = new Date(now)
    xTo.setDate(xTo.getDate() + 2)
    const xList = (await ensureOrders(xFrom, xTo, true))
      .filter(isValidOrder)
      .filter((o) => new Date(o.created_at) >= xFrom)
    let xCash = 0
    let xCard = 0
    for (const o of xList) {
      const d = distributeOrderPaymentForZRaport(o)
      xCash += d.cash
      xCard += d.card + d.online
    }
    const xTotal = xList.reduce((s, o) => s + o.total, 0)
    const vatAgg = aggregateZReportVatForTenant(
      tenant,
      xList.map((o) => ({
        total: o.total,
        items: (o as { items?: unknown }).items,
        order_type: o.order_type,
      })),
      tenantInfo?.btw_percentage,
      vatContext,
    )

    const zRes = await adminDb.upsert('z_reports', {
      tenant_slug: tenant,
      report_date: dateStr,
      order_count: xList.length,
      subtotal: vatAgg.subtotalExcl,
      tax_low: vatAgg.tax_low,
      tax_mid: vatAgg.tax_mid,
      tax_high: vatAgg.tax_high,
      total: xTotal,
      cash_payments: xCash,
      card_payments: xCard,
      online_payments: 0,
      btw_percentage: resolveTenantBtwPercentage(tenant, tenantInfo?.btw_percentage, 6),
      generated_at: now.toISOString(),
      business_name: tenantInfo?.business_name || tenant,
    }, { tenantSlug: tenant, onConflict: 'tenant_slug,report_date'})
    if (!zRes.ok) {
      console.error('[rapporten] Z-rapport opslaan mislukt:', zRes.error)
      alert(`Z-rapport opslaan mislukt: ${zRes.error}`)
      setZGenerating(false)
      return
    }

    await saveTenantSettings({ tenant_slug: tenant, report_register_opening_cash: 0 })
    setOpeningCash(0)
    setClosingCash(0)
    setShowZConfirm(false)
    setZGenerating(false)
    await loadData()
  }

  // ── Boekhouding export ──
  const exportBoekhoudCSV = () => {
    const selected = zReports.filter(r => selectedZReports.includes(r.id))
    const headers = ['Datum','Bestellingen','Contant','PIN/Kaart','Online','BTW Laag','BTW Midden','BTW Hoog','Totaal']
    const rows = selected.map(r => [
      r.report_date, String(r.order_count),
      r.cash_payments.toFixed(2).replace('.',','),
      r.card_payments.toFixed(2).replace('.',','),
      r.online_payments.toFixed(2).replace('.',','),
      r.tax_low.toFixed(2).replace('.',','),
      r.tax_mid.toFixed(2).replace('.',','),
      r.tax_high.toFixed(2).replace('.',','),
      r.total.toFixed(2).replace('.',','),
    ])
    const csv = [`"${tenantInfo?.business_name||tenant}"`, '"SCARDa-compatibele Z-Rapport Export"', '',
      headers.map(h=>`"${h}"`).join(';'),
      ...rows.map(r=>r.map(c=>`"${c}"`).join(';')),
    ].join('\n')
    const blob = new Blob(['\ufeff'+csv], {type:'text/csv;charset=utf-8;'})
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob)
    a.download = `z-rapporten-${tenant}.csv`; a.click()
  }

  const exportBoekhoudPDF = () => {
    const selected = zReports.filter(r => selectedZReports.includes(r.id))
    const totalRev = selected.reduce((s,r)=>s+r.total,0)
    const html = `<!DOCTYPE html><html><head><title>Z-Rapporten Export</title>
    <style>body{font-family:Arial,sans-serif;padding:40px}table{width:100%;border-collapse:collapse}
    th,td{padding:8px;border:1px solid #ddd}th{background:#f5f5f5}.footer{color:#999;font-size:11px;margin-top:20px}
    @media print{button{display:none}}</style></head><body>
    <h1> Z-Rapporten Export</h1>
    <p><strong>${tenantInfo?.business_name||tenant}</strong> — ${selected.length} rapporten — Totaal: €${totalRev.toFixed(2)}</p>
    <table><tr><th>Datum</th><th>Bonnen</th><th>Contant</th><th>PIN/Kaart</th><th>Totaal</th></tr>
    ${selected.map(r=>`<tr><td>${r.report_date}</td><td>${r.order_count}</td><td>€${r.cash_payments.toFixed(2)}</td><td>€${r.card_payments.toFixed(2)}</td><td><strong>€${r.total.toFixed(2)}</strong></td></tr>`).join('')}
    </table><div class="footer">Gegenereerd op ${new Date().toLocaleString('nl-NL')}</div>
    <button onclick="window.print()" style="margin-top:20px;padding:10px 20px;background:#10b981;color:white;border:none;border-radius:8px;cursor:pointer"> Afdrukken</button>
    </body></html>`
    const w = window.open('','_blank','width=900,height=700')
    if (w) { w.document.write(html); w.document.close() }
  }

  const exportBoekhoudJSON = () => {
    const selected = zReports.filter(r => selectedZReports.includes(r.id))
    const data = JSON.stringify({ business: tenantInfo?.business_name||tenant, exported_at: new Date().toISOString(), z_reports: selected }, null, 2)
    const blob = new Blob([data], {type:'application/json'})
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob)
    a.download = `z-rapporten-${tenant}.json`; a.click()
  }

  const toggleZReport = (id: string) => setSelectedZReports(prev => prev.includes(id) ? prev.filter(x=>x!==id) : [...prev, id])
  const toggleAllZReports = () => setSelectedZReports(prev => prev.length === zReports.length ? [] : zReports.map(r=>r.id))

  // ── X-rapport printen ──
  const printXReport = () => {
    const vatRows = [
      xVat.tax_low ? `<div class="row"><span>BTW 6%</span><span>${fmt(xVat.tax_low)}</span></div>` : '',
      xVat.tax_mid ? `<div class="row"><span>BTW 9% / 12%</span><span>${fmt(xVat.tax_mid)}</span></div>` : '',
      xVat.tax_high ? `<div class="row"><span>BTW 21%</span><span>${fmt(xVat.tax_high)}</span></div>` : '',
    ].join('')
    const html = `<!DOCTYPE html><html><head><title>X-Rapport</title>
    <style>body{font-family:'Courier New',monospace;font-size:13px;max-width:400px;margin:0 auto;padding:20px}
    h1{font-size:18px;text-align:center;border-bottom:2px solid #000;padding-bottom:8px}
    .row{display:flex;justify-content:space-between;padding:4px 0}
    .divider{border-top:1px dashed #000;margin:8px 0}
    .total{font-size:16px;font-weight:bold}
    @media print{button{display:none}}</style></head><body>
    <h1> X-RAPPORT</h1>
    <div class="row"><span>${tenantInfo?.business_name||tenant}</span></div>
    <div class="row"><span>Datum: ${new Date().toLocaleString('nl-NL')}</span></div>
    ${lastZGeneratedAt?`<div class="row"><span>Sinds Z: ${new Date(lastZGeneratedAt).toLocaleString('nl-NL')}</span></div>`:'<div class="row"><span>Nog geen Z-rapport</span></div>'}
    <div class="divider"></div>
    <div class="row"><span>Transacties</span><span>${xData.count}</span></div>
    <div class="row"><span> Contant</span><span>${fmt(xData.cash)}</span></div>
    <div class="row"><span> PIN/Kaart</span><span>${fmt(xData.card)}</span></div>
    <div class="divider"></div>
    <div class="row"><span>Excl. BTW</span><span>${fmt(xVat.subtotalExcl)}</span></div>
    ${vatRows || `<div class="row"><span>BTW</span><span>${fmt(xVat.totalTax)}</span></div>`}
    <div class="divider"></div>
    <div class="row total"><span>TOTAAL</span><span>${fmt(xData.total)}</span></div>
    <div class="divider"></div>
    <div class="row"><span>Begin Kas</span><span>${fmt(openingCash)}</span></div>
    <div class="row total"><span>Verwachte Kas</span><span>${fmt(xData.expectedCash)}</span></div>
    <br><button onclick="window.print()"> Afdrukken</button>
    </body></html>`
    const w = window.open('','_blank','width=500,height=600')
    if (w) { w.document.write(html); w.document.close() }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────────
  const tabs: { id: Tab; label: string; icon: string; activeColor: string }[] = [
    { id:'xrapport',    label:'X-Rapport',   icon: '', activeColor:'bg-gray-900 text-white'},
    { id:'zrapport',    label:'Z-Rapport',   icon: '', activeColor:'bg-red-500 text-white'},
    { id:'boekhouding', label:'Boekhouding', icon: '', activeColor:'bg-emerald-500 text-white'},
    { id:'facturen',    label:'Facturen',    icon: '', activeColor:'bg-purple-500 text-white'},
  ]

  return (
      <div className="max-w-6xl mx-auto">
      {/* ── Header ── */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <h1 className="text-2xl font-bold text-gray-900">Rapportages</h1>
        <div className="flex items-center gap-2 flex-wrap">
          {isTheLagoonTenant(tenant) ? (
            <Link
              href={`/shop/${tenant}/admin/rapporten/jetons`}
              className="px-4 py-2 rounded-xl font-medium text-sm bg-[#1e293b] text-white"
            >
              Jetons
            </Link>
          ) : null}
          {tabs.map(t => (
            <button key={t.id} onClick={()=>setTab(t.id)}
              className={`px-4 py-2 rounded-xl font-medium text-sm transition-all ${tab===t.id ? t.activeColor : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
              {t.icon} {t.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="text-center"><div className="w-10 h-10 border-4 border-gray-200 border-t-blue-500 rounded-full animate-spin mx-auto mb-3"/><p className="text-gray-500">Laden...</p></div>
        </div>
      ) : (
        <>

        {/* ══════════════════════════════════════════════════════════════════════
            TAB: X-RAPPORT
        ══════════════════════════════════════════════════════════════════════ */}
        {tab === 'xrapport' && (
          <div className="space-y-5">
            {/* Header */}
            <div className="bg-blue-50 border border-blue-200 rounded-2xl p-6">
              <div className="flex items-center gap-3 mb-3">
                <span className="text-4xl"></span>
                <div>
                  <h2 className="text-xl font-bold text-blue-700">X-Rapport</h2>
                  <p className="text-blue-500 text-sm">Tussentijds overzicht (geen afsluiting)</p>
                </div>
              </div>
              <p className="text-sm text-blue-400">
                Sinds laatste Z-rapport: {lastZGeneratedAt ? new Date(lastZGeneratedAt).toLocaleString('nl-NL') : 'Nog geen Z-rapport'}
              </p>
            </div>

            {/* Begin Kas */}
            <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm">
              <div className="flex items-center gap-2 mb-4">
                <span className="text-emerald-500"></span>
                <h3 className="font-semibold text-gray-800">Begin Kas</h3>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-2xl font-bold text-gray-900">{fmt(openingCash)}</span>
                <input type="number" value={openingCash||''} onChange={e=>{const v=parseFloat(e.target.value)||0;setOpeningCash(v);schedulePersistOpeningCash(v)}}
                  placeholder="0.00" step="0.01" min={0}
                  className="px-3 py-2 rounded-xl bg-gray-100 border border-gray-200 w-36 text-sm focus:outline-none focus:border-blue-300"/>
              </div>
            </div>

            {/* 4 stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label:'Transacties',   value:String(xData.count),    color:'text-gray-900'},
                { label:'Totaal Omzet',  value:fmt(xData.total),       color:'text-emerald-500'},
                { label:'Contant',       value:fmt(xData.cash),        color:'text-gray-900'},
                { label:'PIN/Kaart',     value:fmt(xData.card),        color:'text-gray-900'},
              ].map(s => (
                <div key={s.label} className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm">
                  <p className="text-sm text-gray-400 mb-2">{s.label}</p>
                  <p className={`text-3xl font-bold ${s.color}`}>{s.value}</p>
                </div>
              ))}
            </div>

            {/* Verwachte Kas */}
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-emerald-700 mb-1">Verwachte Kas</h3>
                <p className="text-sm text-emerald-500">Begin kas + contante verkopen</p>
              </div>
              <p className="text-4xl font-bold text-emerald-600">{fmt(xData.expectedCash)}</p>
            </div>

            {/* BTW + Kortingen */}
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm">
                <p className="text-sm text-gray-400 mb-2">BTW Totaal</p>
                <p className="text-2xl font-bold text-gray-900">{fmt(xVat.totalTax)}</p>
                <p className="mt-2 text-xs text-gray-500">
                  6% {fmt(xVat.tax_low)} · 9/12% {fmt(xVat.tax_mid)} · 21% {fmt(xVat.tax_high)}
                </p>
              </div>
              <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm">
                <p className="text-sm text-gray-400 mb-2">Kortingen</p>
                <p className="text-2xl font-bold text-accent">{fmt(xData.discounts)}</p>
              </div>
            </div>

            {/* Print knop */}
            <button onClick={printXReport} className="w-full py-4 bg-gray-900 hover:bg-black text-white font-bold rounded-2xl flex items-center justify-center gap-2 transition-colors text-lg">
               X-Rapport Printen
            </button>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════
            TAB: Z-RAPPORT
        ══════════════════════════════════════════════════════════════════════ */}
        {tab === 'zrapport' && (
          <div className="space-y-5">
            {/* Header */}
            <div className="bg-red-50 border border-red-200 rounded-2xl p-6">
              <div className="flex items-center gap-3 mb-3">
                <span className="text-4xl"></span>
                <div>
                  <h2 className="text-xl font-bold text-red-600">Z-Rapport</h2>
                  <p className="text-red-400 text-sm">Dagafsluiting - Tellers worden gereset</p>
                </div>
              </div>
              <p className="text-sm text-red-400"> Let op: Na het genereren van een Z-rapport worden de tellers gereset!</p>
            </div>

            {/* Huidige periode samenvatting */}
            <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm">
              <h3 className="font-bold text-gray-800 mb-4">Huidige Periode Samenvatting</h3>
              <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
                {[
                  { label:'Transacties:', value:String(xData.count), color:'text-gray-900'},
                  { label:'Totaal Omzet:', value:fmt(xData.total), color:'text-emerald-500'},
                  { label:'Contant:', value:fmt(xData.cash), color:'text-gray-900'},
                  { label:'PIN/Kaart:', value:fmt(xData.card), color:'text-gray-900'},
                  { label:'Begin Kas:', value:fmt(openingCash), color:'text-gray-900'},
                  { label:'Verwachte Kas:', value:fmt(xData.expectedCash), color:'text-emerald-500'},
                ].map(r => (
                  <div key={r.label} className="flex justify-between py-2 border-b border-gray-100">
                    <span className="text-gray-500">{r.label}</span>
                    <span className={`font-bold ${r.color}`}>{r.value}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Getelde kas */}
            <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm">
              <div className="flex items-center gap-2 mb-4">
                <span className="text-red-400"></span>
                <h3 className="font-semibold text-gray-800">Getelde Kas (Eind)</h3>
              </div>
              <input type="number" value={closingCash||''} onChange={e=>setClosingCash(parseFloat(e.target.value)||0)}
                placeholder="Vul het getelde bedrag in..."
                className="w-full px-4 py-4 rounded-xl bg-gray-50 border border-gray-200 text-xl focus:outline-none focus:border-red-300"
                step="0.01"/>
              {closingCash > 0 && (
                <div className={`mt-4 p-4 rounded-xl ${Math.abs(closingCash-xData.expectedCash)<1?'bg-emerald-50 border border-emerald-200':'bg-red-50 border border-red-200'}`}>
                  <p className="font-bold text-sm">Verschil: {fmt(closingCash-xData.expectedCash)}</p>
                  <p className="text-xs text-gray-500 mt-1">
                    {Math.abs(closingCash-xData.expectedCash)<1?'Kas klopt!':closingCash>xData.expectedCash?'Kas is te hoog':'Kas tekort'}
                  </p>
                </div>
              )}
            </div>

            {/* Z-rapport genereren */}
            {!showZConfirm ? (
              <button onClick={()=>setShowZConfirm(true)}
                className="w-full py-4 bg-red-400 hover:bg-red-500 text-white font-bold rounded-2xl flex items-center justify-center gap-2 transition-colors text-lg">
                 Z-Rapport Genereren & Dag Afsluiten
              </button>
            ) : (
              <div className="bg-red-50 border-2 border-red-300 rounded-2xl p-6">
                <p className="font-bold text-red-600 mb-2"> Weet je het zeker?</p>
                <p className="text-sm text-gray-500 mb-4">Na het genereren worden alle tellers gereset. Dit kan niet ongedaan worden gemaakt.</p>
                <div className="flex gap-3">
                  <button onClick={()=>setShowZConfirm(false)} className="flex-1 py-3 rounded-xl bg-gray-100 hover:bg-gray-200 font-semibold text-gray-600 transition-colors">Annuleer</button>
                  <button onClick={generateZReport} disabled={zGenerating} className="flex-1 py-3 rounded-xl bg-red-500 hover:bg-red-600 text-white font-bold transition-colors disabled:opacity-50">
                    {zGenerating ? 'Bezig...': 'Bevestigen'}
                  </button>
                </div>
              </div>
            )}

            {/* Geschiedenis */}
            {zReports.length > 0 && (
              <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm">
                <h3 className="font-bold text-gray-800 mb-4"> Vorige Z-Rapporten</h3>
                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {zReports.map(r => (
                    <div key={r.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                      <div>
                        <p className="font-bold text-sm text-gray-800">{new Date(r.generated_at).toLocaleString('nl-NL')}</p>
                        <p className="text-xs text-gray-400">{r.order_count} transacties</p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-emerald-500">{fmt(r.total)}</p>
                        <p className="text-xs text-gray-400"> {fmt(r.cash_payments)} |  {fmt(r.card_payments)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════
            TAB: BOEKHOUDING
        ══════════════════════════════════════════════════════════════════════ */}
        {tab === 'boekhouding' && (
          <div className="space-y-5">
            {/* Header */}
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6">
              <div className="flex items-center gap-3 mb-3">
                <span className="text-4xl"></span>
                <div>
                  <h2 className="text-xl font-bold text-emerald-700">Bockhoud Export</h2>
                  <p className="text-emerald-500 text-sm">SCARDa-compatibele export voor je boekhouder</p>
                </div>
              </div>
              <p className="text-sm text-emerald-400">Exporteer afgesloten Z-rapporten naar CSV, PDF of JSON formaat. Alleen definitieve dagafsluitingen kunnen geëxporteerd worden.</p>
            </div>

            {/* Z-rapporten selecteren */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-gray-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-emerald-500"></span>
                  <h3 className="font-semibold text-gray-800">Selecteer Z-Rapporten</h3>
                </div>
                <button onClick={toggleAllZReports} className="text-sm text-blue-500 hover:underline">
                  {selectedZReports.length === zReports.length ? 'Deselecteer alles': 'Selecteer alles'}
                </button>
              </div>
              {zReports.length === 0 ? (
                <div className="p-12 text-center">
                  <span className="text-5xl block mb-4"></span>
                  <p className="text-gray-500 font-medium">Nog geen afgesloten Z-rapporten beschikbaar.</p>
                  <p className="text-gray-400 text-sm mt-1">Sluit eerst een dag af via het Z-Rapport tabblad.</p>
                </div>
              ) : (
                <div className="max-h-80 overflow-y-auto">
                  {zReports.map(r => (
                    <div key={r.id} onClick={()=>toggleZReport(r.id)}
                      className={`p-4 border-b border-gray-50 cursor-pointer transition-colors hover:bg-gray-50 ${selectedZReports.includes(r.id)?'bg-emerald-50':''}`}>
                      <div className="flex items-center gap-4">
                        <div className={`w-6 h-6 rounded-md border-2 flex items-center justify-center flex-shrink-0 ${selectedZReports.includes(r.id)?'bg-emerald-500 border-emerald-500':'border-gray-300'}`}>
                          {selectedZReports.includes(r.id) && <span className="text-white text-xs"></span>}
                        </div>
                        <div className="flex-1">
                          <p className="font-bold text-sm text-gray-800">{r.report_date}</p>
                          <p className="text-xs text-gray-400">Afgesloten: {new Date(r.generated_at).toLocaleString('nl-NL')}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-emerald-500">{fmt(r.total)}</p>
                          <p className="text-xs text-gray-400">{r.order_count} transacties</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Samenvatting selectie */}
            {selectedZReports.length > 0 && (
              <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm">
                <h3 className="font-bold text-gray-800 mb-4">Samenvatting selectie</h3>
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div><p className="text-2xl font-bold text-emerald-500">{selectedZReports.length}</p><p className="text-xs text-gray-400">Dagen</p></div>
                  <div><p className="text-2xl font-bold text-blue-500">{fmt(zReports.filter(r=>selectedZReports.includes(r.id)).reduce((s,r)=>s+r.total,0))}</p><p className="text-xs text-gray-400">Totale omzet</p></div>
                  <div><p className="text-2xl font-bold text-purple-500">{fmt(zReports.filter(r=>selectedZReports.includes(r.id)).reduce((s,r)=>s+r.tax_low+r.tax_mid+r.tax_high,0))}</p><p className="text-xs text-gray-400">Totale BTW</p></div>
                </div>
              </div>
            )}

            {/* Export knoppen */}
            <div className="grid grid-cols-3 gap-4">
              <button onClick={()=>selectedZReports.length>0&&exportBoekhoudCSV()} disabled={selectedZReports.length===0}
                className="flex items-center justify-center gap-2 py-4 bg-emerald-500 hover:bg-emerald-600 disabled:bg-gray-300 text-white font-bold rounded-2xl transition-colors text-sm">
                 Export CSV
              </button>
              <button onClick={()=>selectedZReports.length>0&&exportBoekhoudPDF()} disabled={selectedZReports.length===0}
                className="flex items-center justify-center gap-2 py-4 bg-gray-500 hover:bg-gray-600 disabled:bg-gray-300 text-white font-bold rounded-2xl transition-colors text-sm">
                 Export PDF
              </button>
              <button onClick={()=>selectedZReports.length>0&&exportBoekhoudJSON()} disabled={selectedZReports.length===0}
                className="flex items-center justify-center gap-2 py-4 bg-gray-900 hover:bg-black disabled:bg-gray-300 text-white font-bold rounded-2xl transition-colors text-sm">
                 Export JSON
              </button>
            </div>

            {/* Info */}
            <div className="bg-blue-50 border border-blue-100 rounded-2xl p-5">
              <p className="font-semibold text-blue-700 mb-3">ℹ Over SCARDa Export</p>
              <ul className="space-y-1.5 text-sm text-blue-600">
                <li>• CSV formaat is geschikt voor import in boekhoudpakketten</li>
                <li>• Kolommen: datum, omzet, cash, kaart, online, BTW per tarief, tickets</li>
                <li>• Alleen afgesloten Z-rapporten zijn exporteerbaar</li>
                <li>• Elke export wordt gelogd in de audit trail</li>
              </ul>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════
            TAB: FACTUREN
        ══════════════════════════════════════════════════════════════════════ */}
        {tab === 'facturen' && (
          <div className="space-y-5">
            <div className="bg-purple-50 border border-purple-200 rounded-2xl p-6">
              <div className="flex items-center gap-3">
                <span className="text-4xl"></span>
                <div>
                  <h2 className="text-xl font-bold text-purple-700">Facturen Overzicht</h2>
                  <p className="text-purple-400 text-sm">Per maand archief</p>
                </div>
              </div>
            </div>
            <div className="bg-white rounded-2xl p-12 border border-gray-200 shadow-sm text-center">
              <span className="text-5xl block mb-4"></span>
              <p className="text-gray-500 font-medium">Facturen module</p>
              <p className="text-gray-400 text-sm mt-2">Facturen worden beheerd via het facturatie systeem</p>
            </div>
          </div>
        )}
        </>
      )}


      <div className="mt-12 pb-8 text-center">
        <p className="text-xs text-gray-300">Vysion kassa's @ 2026</p>
      </div>
    </div>
  )
}
