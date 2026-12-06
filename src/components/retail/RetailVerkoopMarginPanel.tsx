'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLanguage } from '@/i18n'
import { authFetch } from '@/lib/auth-headers'
import {
  RETAIL_MARGIN_BTW_OPTIONS,
  normalizeRetailMarginBtw,
  retailMarginFromPrices,
} from '@/lib/retail-product-margin'
import type { RetailMarginProductRow } from '@/lib/retail-product-margin'

export function RetailVerkoopMarginPanel({ tenant }: { tenant: string }) {
  const { t } = useLanguage()
  const [products, setProducts] = useState<RetailMarginProductRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await authFetch(
        `/api/retail/backoffice?tenant=${encodeURIComponent(tenant)}&op=margin-products`,
      )
      const json = (await res.json()) as {
        ok?: boolean
        products?: RetailMarginProductRow[]
        error?: string
      }
      if (!json.ok) {
        setError(
          json.error === 'migration_required'
            ? t('salesPage.retailMargin.migrationHint')
            : json.error || t('salesPage.retailMargin.loadError'),
        )
        setProducts([])
        return
      }
      setProducts(json.products ?? [])
    } catch {
      setError(t('salesPage.retailMargin.loadError'))
    } finally {
      setLoading(false)
    }
  }, [tenant, t])

  useEffect(() => {
    void load()
  }, [load])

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
      setError(json.error || t('salesPage.retailMargin.saveError'))
      return
    }
    setError('')
    void load()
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
      const { profitIncl } = retailMarginFromPrices(
        p.price,
        p.cost_price,
        p.effective_margin_btw,
      )
      if (profitIncl == null) continue
      withCost += 1
      sumIncl += profitIncl
    }
    return { withCost, sumIncl: Math.round(sumIncl * 100) / 100 }
  }, [filtered])

  return (
    <div className="mb-8 rounded-2xl border border-emerald-100 bg-white p-6 shadow-sm">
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
        />
      </div>

      {error ? <p className="mb-3 text-sm text-red-600">{error}</p> : null}

      {loading ? (
        <p className="text-sm text-gray-500">{t('adminPages.common.loading')}</p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-gray-500">{t('salesPage.retailMargin.empty')}</p>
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
                  const btw =
                    product.retail_margin_btw_percentage ?? product.effective_margin_btw
                  const { profitIncl, profitExcl } = retailMarginFromPrices(
                    product.price,
                    product.cost_price,
                    btw,
                  )
                  return (
                    <tr key={product.id} className="border-t border-gray-100">
                      <td className="max-w-[14rem] px-3 py-2 font-medium text-gray-900">
                        {product.name}
                      </td>
                      <td className="px-3 py-2">
                        <input
                          key={`${product.id}-cost-${product.cost_price}`}
                          type="text"
                          inputMode="decimal"
                          defaultValue={product.cost_price ?? ''}
                          className="w-28 rounded-lg border border-gray-200 px-2 py-1 tabular-nums"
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
                          onChange={(e) =>
                            void save(product, { marginBtwPercent: e.target.value })
                          }
                        >
                          {RETAIL_MARGIN_BTW_OPTIONS.map((v) => (
                            <option key={v} value={v}>
                              {v}%
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        {profitIncl == null ? (
                          <span className="text-gray-400">—</span>
                        ) : (
                          <span
                            className={
                              profitIncl < 0 ? 'font-semibold text-red-600' : 'font-semibold text-emerald-700'
                            }
                          >
                            €{profitIncl.toFixed(2)}
                            <span className="ml-1 text-xs font-normal text-gray-500">
                              ({t('salesPage.retailMargin.exclShort')} €
                              {profitExcl != null ? profitExcl.toFixed(2) : '—'})
                            </span>
                          </span>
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