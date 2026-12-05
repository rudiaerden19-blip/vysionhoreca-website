'use client'

import { useEffect, useMemo, useState } from 'react'
import type { RetailPosSku } from '@/lib/retail-pos-catalog'
import {
  filterRetailFruitSkus,
  formatRetailWeightKgDisplay,
  parseRetailWeightKgInput,
  retailPayableForWeightLine,
} from '@/lib/retail-fruit-weight'

const WEIGHT_KEYS = ['7', '8', '9', 'C', '4', '5', '6', '←', '1', '2', '3', 'OK', '0', ','] as const

export function RetailFruitSalesDialog({
  open,
  skus,
  locale,
  uiPlateClass,
  uiBtnClass,
  labels,
  onClose,
  onConfirmWeight,
}: {
  open: boolean
  skus: RetailPosSku[]
  locale: string
  uiPlateClass: string
  uiBtnClass: string
  labels: {
    title: string
    empty: string
    weightTitle: string
    perKg: string
    weightConfirm: string
    weightInvalid: string
    back: string
    close: string
  }
  onClose: () => void
  onConfirmWeight: (sku: RetailPosSku, weightKg: number) => void
}) {
  const fruitSkus = useMemo(() => filterRetailFruitSkus(skus), [skus])
  const [picked, setPicked] = useState<RetailPosSku | null>(null)
  const [weightDraft, setWeightDraft] = useState('')
  const [weightError, setWeightError] = useState(false)

  useEffect(() => {
    if (!open) return
    setPicked(null)
    setWeightDraft('')
    setWeightError(false)
  }, [open])

  if (!open) return null

  const weightKg = parseRetailWeightKgInput(weightDraft)
  const previewTotal =
    picked && weightKg != null ? retailPayableForWeightLine(picked.price, weightKg) : null

  function resetAndClose() {
    setPicked(null)
    setWeightDraft('')
    setWeightError(false)
    onClose()
  }

  function onWeightKey(key: string) {
    setWeightError(false)
    if (key === 'C') {
      setWeightDraft('')
      return
    }
    if (key === '←') {
      setWeightDraft((w) => w.slice(0, -1))
      return
    }
    if (key === 'OK') {
      if (picked && weightKg != null && weightKg > 0) {
        onConfirmWeight(picked, weightKg)
        setPicked(null)
        setWeightDraft('')
        setWeightError(false)
        onClose()
      } else {
        setWeightError(true)
      }
      return
    }
    if (key === ',') {
      setWeightDraft((w) => (w.includes(',') || w.includes('.') ? w : w + ','))
      return
    }
    setWeightDraft((w) => {
      const next = w + key
      const norm = next.replace(',', '.')
      const parts = norm.split('.')
      if (parts[1] && parts[1].length > 3) return w
      return next.length > 12 ? w : next
    })
  }

  return (
    <div
      className="fixed inset-0 z-[142] flex items-center justify-center bg-black/75 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="retail-fruit-dialog-title"
      data-testid="retail-fruit-dialog"
    >
      <div
        className={`flex max-h-[min(92dvh,720px)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/10 shadow-2xl ${uiPlateClass}`}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <h2 id="retail-fruit-dialog-title" className="text-lg font-bold text-white">
            {picked ? labels.weightTitle.replace('{name}', picked.name) : labels.title}
          </h2>
          <button
            type="button"
            className={`rounded-xl px-3 py-2 text-sm font-semibold ${uiBtnClass}`}
            onClick={() => (picked ? setPicked(null) : resetAndClose())}
          >
            {picked ? labels.back : labels.close}
          </button>
        </div>

        {!picked ? (
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {fruitSkus.length === 0 ? (
              <p className="px-2 py-8 text-center text-sm text-white/75">{labels.empty}</p>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {fruitSkus.map((sku) => (
                  <button
                    key={sku.lineKey}
                    type="button"
                    data-testid={`retail-fruit-tile-${sku.productId}`}
                    className={`min-h-[4.5rem] touch-manipulation rounded-xl border border-white/15 px-2 py-3 text-left ${uiBtnClass}`}
                    onClick={() => {
                      setPicked(sku)
                      setWeightDraft('')
                      setWeightError(false)
                    }}
                  >
                    <span className="line-clamp-2 text-sm font-bold leading-tight text-white">{sku.name}</span>
                    <span className="mt-1 block text-xs tabular-nums text-white/80">
                      €{sku.price.toFixed(2)} {labels.perKg}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
            <p className="text-center text-3xl font-bold tabular-nums text-white">
              {weightDraft || '0'}
              <span className="ml-2 text-base font-semibold text-white/70">kg</span>
            </p>
            {previewTotal != null ? (
              <p className="text-center text-lg font-semibold tabular-nums text-emerald-300">
                €{previewTotal.toFixed(2)}
              </p>
            ) : null}
            {weightError ? (
              <p className="text-center text-sm font-semibold text-red-300">{labels.weightInvalid}</p>
            ) : null}
            <div className="grid grid-cols-4 gap-2">
              {WEIGHT_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  data-testid={key === 'OK' ? 'retail-fruit-weight-confirm' : undefined}
                  className={`min-h-[3rem] touch-manipulation rounded-xl text-lg font-bold ${uiBtnClass} ${
                    key === 'OK' ? 'col-span-2 bg-emerald-600 text-white' : ''
                  }`}
                  onClick={() => onWeightKey(key)}
                >
                  {key}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="min-h-[3rem] touch-manipulation rounded-xl bg-emerald-600 text-lg font-bold text-white"
              onClick={() => onWeightKey('OK')}
            >
              {labels.weightConfirm}
              {previewTotal != null ? ` · €${previewTotal.toFixed(2)}` : ''}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}