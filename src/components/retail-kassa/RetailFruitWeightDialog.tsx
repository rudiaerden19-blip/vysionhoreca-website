'use client'

import { useEffect, useMemo, useState } from 'react'
import type { RetailPosSku } from '@/lib/retail-pos-catalog'
import {
  filterRetailFruitSkus,
  parseRetailWeightKgInput,
  retailPayableForWeightLine,
} from '@/lib/retail-fruit-weight'

const NUM_KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', ','] as const

export function RetailFruitWeightDialog({
  open,
  skus,
  labels,
  btnClass,
  onClose,
  onAdd,
}: {
  open: boolean
  skus: RetailPosSku[]
  labels: {
    title: string
    empty: string
    weightLabel: string
    pricePerKgLine: string
    totalLine: string
    add: string
    back: string
    invalidWeight: string
    perKg: string
  }
  btnClass: string
  onClose: () => void
  onAdd: (sku: RetailPosSku, weightKg: number) => void
}) {
  const fruitSkus = useMemo(() => filterRetailFruitSkus(skus), [skus])
  const [picked, setPicked] = useState<RetailPosSku | null>(null)
  const [weightDraft, setWeightDraft] = useState('')
  const [badWeight, setBadWeight] = useState(false)

  useEffect(() => {
    if (!open) return
    setPicked(null)
    setWeightDraft('')
    setBadWeight(false)
  }, [open])

  if (!open) return null

  const weightKg = parseRetailWeightKgInput(weightDraft)
  const total =
    picked && weightKg != null ? retailPayableForWeightLine(picked.price, weightKg) : null

  function reset() {
    setPicked(null)
    setWeightDraft('')
    setBadWeight(false)
    onClose()
  }

  function pushKey(key: string) {
    setBadWeight(false)
    if (key === ',') {
      setWeightDraft((w) => (w.includes(',') || w.includes('.') ? w : w + ','))
      return
    }
    setWeightDraft((w) => {
      const next = w + key
      const norm = next.replace(',', '.')
      const dec = norm.split('.')[1]
      if (dec && dec.length > 3) return w
      return next.length > 12 ? w : next
    })
  }

  function confirm() {
    if (!picked || weightKg == null || weightKg <= 0) {
      setBadWeight(true)
      return
    }
    const sku = picked
    const kg = weightKg
    setPicked(null)
    setWeightDraft('')
    setBadWeight(false)
    onClose()
    onAdd(sku, kg)
  }

  return (
  <>
    <div
      className="fixed inset-0 z-[142] flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      data-testid="retail-fruit-dialog"
    >
      <div className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#2a241e] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <h2 className="text-lg font-bold text-white">{labels.title}</h2>
          <button type="button" className={`rounded-xl px-3 py-2 text-sm font-semibold ${btnClass}`} onClick={reset}>
            ✕
          </button>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto p-2">
          {fruitSkus.length === 0 ? (
            <li className="px-3 py-10 text-center text-sm text-white/75">{labels.empty}</li>
          ) : (
            fruitSkus.map((sku) => (
              <li key={sku.lineKey}>
                <button
                  type="button"
                  data-testid={`retail-fruit-pick-${sku.productId}`}
                  className="mb-1 flex w-full items-center justify-between rounded-xl border border-white/10 px-4 py-4 text-left touch-manipulation hover:bg-white/5"
                  onClick={() => {
                    setPicked(sku)
                    setWeightDraft('')
                    setBadWeight(false)
                  }}
                >
                  <span className="text-base font-bold text-white">{sku.name}</span>
                  <span className="text-sm tabular-nums text-emerald-300">
                    €{sku.price.toFixed(2)} {labels.perKg}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>

    {picked ? (
      <div
        className="fixed inset-0 z-[143] flex items-center justify-center bg-black/85 p-4"
        role="dialog"
        aria-modal="true"
        data-testid="retail-fruit-weight-dialog"
      >
        <div className="flex w-full max-w-md flex-col gap-3 overflow-hidden rounded-2xl border border-emerald-500/40 bg-[#1f3328] p-4 shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-white">{picked.name}</h2>
              <p className="mt-1 text-base font-semibold tabular-nums text-emerald-300">
                {labels.pricePerKgLine.replace('{price}', picked.price.toFixed(2))}
              </p>
            </div>
            <button
              type="button"
              className={`shrink-0 rounded-xl px-3 py-2 text-sm font-semibold ${btnClass}`}
              onClick={() => {
                setPicked(null)
                setWeightDraft('')
                setBadWeight(false)
              }}
            >
              {labels.back}
            </button>
          </div>

          <p className="text-center text-sm font-medium text-white/90">{labels.weightLabel}</p>
          <p className="text-center text-4xl font-bold tabular-nums text-white">
            {weightDraft || '0,000'}
            <span className="ml-2 text-lg font-normal text-white/60">kg</span>
          </p>
          {total != null ? (
            <p className="text-center text-2xl font-bold tabular-nums text-emerald-300">
              {labels.totalLine.replace('{total}', total.toFixed(2))}
            </p>
          ) : null}
          {badWeight ? (
            <p className="text-center text-sm font-semibold text-red-300">{labels.invalidWeight}</p>
          ) : null}
          <div className="grid grid-cols-3 gap-2">
            {NUM_KEYS.map((k) => (
              <button
                key={k}
                type="button"
                className={`min-h-[3rem] rounded-xl text-xl font-bold ${btnClass}`}
                onClick={() => pushKey(k)}
              >
                {k}
              </button>
            ))}
            <button
              type="button"
              className={`min-h-[3rem] rounded-xl text-sm font-bold ${btnClass}`}
              onClick={() => setWeightDraft((w) => w.slice(0, -1))}
            >
              ←
            </button>
            <button
              type="button"
              className={`min-h-[3rem] rounded-xl text-sm font-bold ${btnClass}`}
              onClick={() => setWeightDraft('')}
            >
              C
            </button>
          </div>
          <button
            type="button"
            data-testid="retail-fruit-add"
            className="min-h-[3.5rem] rounded-xl bg-emerald-600 text-lg font-bold text-white touch-manipulation"
            onClick={confirm}
          >
            {labels.add}
            {total != null ? ` · €${total.toFixed(2)}` : ''}
          </button>
        </div>
      </div>
    ) : null}
  </>
  )
}