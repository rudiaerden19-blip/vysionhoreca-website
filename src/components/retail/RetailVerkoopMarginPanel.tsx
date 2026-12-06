'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLanguage } from '@/i18n'
import {
  compareMenuProductsBySortOrder,
  getMenuCategories,
  getMenuProducts,
  type MenuProduct,
} from '@/lib/admin-api'
import { authFetch } from '@/lib/auth-headers'
import { useRetailAdminOskFieldHandlers } from '@/lib/retail-admin-osk-field'
import { scheduleScrollInputAboveKeyboard } from '@/lib/scroll-input-above-keyboard'
import {
  RETAIL_MARGIN_BTW_OPTIONS,
  normalizeRetailMarginBtw,
  parseRetailMarginCostInput,
  retailMarginFromPrices,
} from '@/lib/retail-product-margin'
import type { RetailMarginProductRow } from '@/lib/retail-product-margin'

type MenuProductMarginFields = MenuProduct & {
  cost_price?: number | null
  retail_margin_btw_percentage?: number | null
}

function catalogRowsToMarginProducts(
  catalog: MenuProduct[],
  categories: { id?: string; default_btw_percentage?: number | null }[],
  apiRows: RetailMarginProductRow[] | undefined,
): RetailMarginProductRow[] {
  const apiById = new Map((apiRows ?? []).map((p) => [p.id, p]))
  const categoryBtw = new Map(
    categories.filter((c) => c.id).map((c) => [c.id!, c.default_btw_percentage]),
  )

  return [...catalog]
    .filter((p) => p.id)
    .sort(compareMenuProductsBySortOrder)
    .map((raw) => {
      const p = raw as MenuProductMarginFields
      const id = String(p.id)
      const fromApi = apiById.get(id)
      const marginBtwRaw =
        fromApi?.retail_margin_btw_percentage ?? p.retail_margin_btw_percentage ?? null
      const catBtw = p.category_id ? categoryBtw.get(p.category_id) : undefined
      const cost =
        fromApi?.cost_price ??
        (p.cost_price == null ? null : Number(p.cost_price))
      return {
        id,
        name: p.name,
        price: Number(p.price) || 0,
        cost_price: cost,
        category_id: p.category_id ?? null,
        retail_margin_btw_percentage:
          marginBtwRaw == null ? null : Number(marginBtwRaw),
        effective_margin_btw: normalizeRetailMarginBtw(marginBtwRaw ?? catBtw ?? 21, 21),
      }
    })
}

export function RetailVerkoopMarginPanel({ tenant }: { tenant: string }) {
  const { t } = useLanguage()
  const oskField = useRetailAdminOskFieldHandlers()
  const [products, setProducts] = useState<RetailMarginProductRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [migrationHint, setMigrationHint] = useState(false)
  const [filter, setFilter] = useState('')
  const [draftCost, setDraftCost] = useState<Record<string, string>>({})
  const [draftBtw, setDraftBtw] = useState<Record<string, number>>({})

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    setMigrationHint(false)
    try {
      const [catalog, categories, res] = await Promise.all([
        getMenuProducts(tenant),
        getMenuCategories(tenant),
        authFetch(
          `/api/retail/backoffice?tenant=${encodeURIComponent(tenant)}&op=margin-products`,
        ),
      ])
      const json = (await res.json()) as {
        ok?: boolean
        products?: RetailMarginProductRow[]
        error?: string
        marginBtwColumn?: boolean
      }

      const rows =
        catalog.length > 0
          ? catalogRowsToMarginProducts(catalog, categories, json.products)
          : json.ok
            ? (json.products ?? [])
            : []

      if (rows.length === 0) {
        setError(
          !json.ok || !res.ok
            ? json.error || t('salesPage.retailMargin.loadError')
            : t('salesPage.retailMargin.empty'),
        )
        setProducts([])
        setMigrationHint(json.marginBtwColumn === false)
        return
      }

      setProducts(rows)
      setError(json.ok ? '' : json.error || t('salesPage.retailMargin.loadError'))
      setMigrationHint(json.marginBtwColumn === false)
      setDraftCost({})
      setDraftBtw({})
    } catch {
      setError(t('salesPage.retailMargin.loadError'))
    } finally {
      setLoading(false)
    }
  }, [tenant, t])

  useEffect(() => {
    void load()
  }, [load])

  function scrollField(el: HTMLInputElement | HTMLTextAreaElement) {
    window.requestAnimationFrame(() => {
      scheduleScrollInputAboveKeyboard(el)
    })
  }

  async function save(
    product: RetailMarginProductRow,
    patch: { costPrice?: string; marginBtwPercent?: string },
  ) {
    const res = await authFetch('/api/retail/backoffice', {
      method: 'POST',
      body: JSON.stringify({
        op: 'margin.save',
        tenantSlug: tenant,
        productId: product.id,
        ...(patch.costPrice !== undefined ? { costPrice: patch.costPrice } : {}),
        ...(patch.marginBtwPercent !== undefined ? { marginBtwPercent: patch.marginBtwPercent } : {}),
      }),
    })
    const json = (await res.json()) as { ok?: boolean; error?: string }
    if (!json.ok) {
      if (patch.marginBtwPercent !== undefined && /retail_margin_btw_percentage|column/i.test(json.error || '')) {
        setMigrationHint(true)
      }
      setError(json.error || t('salesPage.retailMargin.saveError'))
      return
    }
    setError('')
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== product.id) return p
        let next = { ...p }
        if (patch.costPrice !== undefined) {
          const parsed = parseRetailMarginCostInput(patch.costPrice)
          next = { ...next, cost_price: parsed }
        }
        if (patch.marginBtwPercent !== undefined) {
          const btw = normalizeRetailMarginBtw(patch.marginBtwPercent, next.effective_margin_btw)
          next = {
            ...next,
            retail_margin_btw_percentage: btw,
            effective_margin_btw: btw,
          }
        }
        return next
      }),
    )
    setDraftCost((prev) => {
      const copy = { ...prev }
      delete copy[product.id]
      return copy
    })
    setDraftBtw((prev) => {
      const copy = { ...prev }
      delete copy[product.id]
      return copy
    })
  }

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase()
    if (!q) return products
    return products.filter((p) => p.name.toLowerCase().includes(q))
  }, [products, filter])

  const totals = useMemo(() => {
    let withCost = 0
    let sumIncl = 0
    for (const p of filtered) {
      const costStr = draftCost[p.id] ?? (p.cost_price != null ? String(p.cost_price) : '')
      const cost = parseRetailMarginCostInput(costStr)
      const btw = draftBtw[p.id] ?? p.retail_margin_btw_percentage ?? p.effective_margin_btw
      const { profitIncl } = retailMarginFromPrices(p.price, cost, btw)
      if (profitIncl == null) continue
      withCost += 1
      sumIncl += profitIncl
    }
    return { withCost, sumIncl: Math.round(sumIncl * 100) / 100 }
  }, [filtered, draftCost, draftBtw])

  return (
    <div
      className="mb-8 rounded-2xl border border-emerald-100 bg-white p-6 shadow-sm"
      data-osk-next="true"
    >
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">{t('salesPage.retailMargin.title')}</h2>
          <p className="mt-1 text-sm text-gray-500">{t('salesPage.retailMargin.subtitle')}</p>
        </div>
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={t('salesPage.retailMargin.searchPlaceholder')}
          className="w-full max-w-xs rounded-xl border border-gray-200 px-3 py-2 text-sm"
          {...oskField}
          onPointerDown={(e) => {
            oskField.onPointerDown(e)
            scrollField(e.currentTarget)
          }}
        />
      </div>

      {migrationHint ? (
        <p className="mb-3 text-sm text-amber-700">{t('salesPage.retailMargin.migrationHint')}</p>
      ) : null}
      {error ? <p className="mb-3 text-sm text-red-600">{error}</p> : null}

      {loading ? (
        <p className="text-sm text-gray-500">{t('adminPages.common.loading')}</p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-gray-500">
          {error || t('salesPage.retailMargin.empty')}
        </p>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-gray-100">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-left text-gray-600">
                <tr>
                  <th className="px-3 py-2 font-medium">{t('salesPage.retailMargin.colProduct')}</th>
                  <th className="px-3 py-2 font-medium">{t('salesPage.retailMargin.colPurchase')}</th>
                  <th className="px-3 py-2 font-medium">{t('salesPage.retailMargin.colSale')}</th>
                  <th className="px-3 py-2 font-medium">{t('salesPage.retailMargin.colVat')}</th>
                  <th className="px-3 py-2 font-medium">{t('salesPage.retailMargin.colProfit')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((product) => {
                  const costStr =
                    draftCost[product.id] ??
                    (product.cost_price != null ? String(product.cost_price) : '')
                  const costParsed = parseRetailMarginCostInput(costStr)
                  const btw =
                    draftBtw[product.id] ??
                    product.retail_margin_btw_percentage ??
                    product.effective_margin_btw
                  const { profitIncl, profitExcl } = retailMarginFromPrices(
                    product.price,
                    costParsed,
                    btw,
                  )
                  return (
                    <tr key={product.id} className="border-t border-gray-100">
                      <td className="max-w-[14rem] px-3 py-2 font-medium text-gray-900">
                        {product.name}
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={costStr}
                          className="w-28 rounded-lg border border-gray-200 px-2 py-1 tabular-nums"
                          {...oskField}
                          onPointerDown={(e) => {
                            oskField.onPointerDown(e)
                            scrollField(e.currentTarget)
                          }}
                          onChange={(e) => {
                            const v = e.target.value
                            setDraftCost((prev) => ({ ...prev, [product.id]: v }))
                          }}
                          onBlur={(e) => void save(product, { costPrice: e.target.value })}
                        />
                      </td>
                      <td className="px-3 py-2 tabular-nums text-gray-700">
                        €{product.price.toFixed(2)}
                      </td>
                      <td className="px-3 py-2">
                        <select
                          className="rounded-lg border border-gray-200 px-2 py-1"
                          value={String(normalizeRetailMarginBtw(btw, 21))}
                          onChange={(e) => {
                            const v = Number(e.target.value)
                            setDraftBtw((prev) => ({ ...prev, [product.id]: v }))
                            void save(product, { marginBtwPercent: e.target.value })
                          }}
                        >
                          {RETAIL_MARGIN_BTW_OPTIONS.map((v) => (
                            <option key={v} value={v}>
                              {v}%
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="min-w-[11rem] px-3 py-2 tabular-nums">
                        {profitIncl == null ? (
                          <span className="text-gray-400">—</span>
                        ) : (
                          <div className="flex flex-col gap-1 text-xs leading-snug">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-gray-600">
                                {t('salesPage.retailMargin.profitPerPiece')}
                              </span>
                              <span
                                className={
                                  profitIncl < 0
                                    ? 'font-semibold text-red-600'
                                    : 'font-semibold text-emerald-700'
                                }
                              >
                                €{profitIncl.toFixed(2)}
                              </span>
                            </div>
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-gray-600">
                                {t('salesPage.retailMargin.profitAfterVat')}
                              </span>
                              <span
                                className={
                                  profitIncl < 0
                                    ? 'font-semibold text-red-600'
                                    : 'font-semibold text-emerald-700'
                                }
                              >
                                €{profitExcl != null ? profitExcl.toFixed(2) : '—'}
                              </span>
                            </div>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-gray-500">{t('salesPage.retailMargin.formula')}</p>
          {totals.withCost > 0 ? (
            <p className="mt-1 text-sm text-gray-700">
              {t('salesPage.retailMargin.totalHint')
                .replace('{count}', String(totals.withCost))
                .replace('{sum}', totals.sumIncl.toFixed(2))}
            </p>
          ) : null}
        </>
      )}
    </div>
  )
}