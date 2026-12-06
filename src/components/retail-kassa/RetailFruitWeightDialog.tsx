'use client'

import { useEffect, useMemo, useState } from 'react'
import type { RetailPosSku } from '@/lib/retail-pos-catalog'
import {
  filterRetailWeightSkus,
  parseRetailWeightKgInput,
  retailPayableForWeightLine,
  type RetailKgNav,
} from '@/lib/retail-fruit-weight'

const NUM_KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', ','] as const

export function RetailFruitWeightDialog({
  open,
  kgNav,
  skus,
  labels,
  btnClass,
  onClose,
  onAdd,
}: {
  open: boolean
  kgNav: RetailKgNav
  skus: RetailPosSku[]
  labels: {
    title: string
    empty: string
    weightLabel: string
    add: string
    back: string
    invalidWeight: string
    perKg: string
  }
  btnClass: string
  onClose: () => void
  onAdd: (sku: RetailPosSku, weightKg: number) => void
}) {
  const fruitSkus = useMemo(() => filterRetailWeightSkus(skus, kgNav), [skus, kgNav])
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
    onAdd(picked, weightKg)
    reset()
  }

  return (
    <div
      className="fixed inset-0 z-[142] flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      data-testid={kgNav === 'vis' ? 'retail-vis-dialog' : 'retail-groente-dialog'}
    >
      <div className="flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#2a241e] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <h2 className="text-lg font-bold text-white">
            {picked ? picked.name : labels.title}
          </h2>
          <button type="button" className={`rounded-xl px-3 py-2 text-sm font-semibold ${btnClass}`} onClick={() => (picked ? setPicked(null) : reset())}>
            {picked ? labels.back : '✕'}
          </button>
        </div>

        {!picked ? (
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {fruitSkus.length === 0 ? (
              <p className="px-3 py-10 text-center text-sm text-white/75">{labels.empty}</p>
            ) : (
              <ul className="grid grid-cols-4 gap-2 sm:gap-2.5">
                {fruitSkus.map((sku) => (
                  <li key={sku.lineKey} className="min-w-0">
                    <button
                      type="button"
                      data-testid={`retail-fruit-pick-${sku.productId}`}
                      className="flex h-full min-h-[4.5rem] w-full flex-col items-start justify-between gap-1 rounded-xl border border-white/10 px-2.5 py-3 text-left touch-manipulation hover:bg-white/5 active:bg-white/10"
                      onClick={() => {
                        setPicked(sku)
                        setWeightDraft('')
                        setBadWeight(false)
                      }}
                    >
                      <span className="line-clamp-3 w-full text-sm font-bold leading-snug text-white sm:text-[15px]">
                        {sku.name}
                      </span>
                      <span className="w-full text-xs tabular-nums text-emerald-300 sm:text-sm">
                        €{sku.price.toFixed(2)} {labels.perKg}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className="mx-auto flex w-full max-w-[22rem] flex-col gap-4 p-4 sm:max-w-[24rem] sm:p-5">
            <p className="text-center text-sm text-white/80">{labels.weightLabel}</p>
            <p className="text-center text-4xl font-bold tabular-nums text-white">
              {weightDraft || '0,000'}
              <span className="ml-2 text-lg font-normal text-white/60">kg</span>
            </p>
            {total != null ? (
              <p className="text-center text-xl font-bold tabular-nums text-emerald-300">= €{total.toFixed(2)}</p>
            ) : null}
            {badWeight ? (
              <p className="text-center text-sm font-semibold text-red-300">{labels.invalidWeight}</p>
            ) : null}
            <div className="grid grid-cols-3 gap-3">
              {NUM_KEYS.map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`flex aspect-square max-h-[5.25rem] min-h-[4.25rem] w-full items-center justify-center rounded-2xl text-2xl font-bold touch-manipulation active:scale-[0.97] ${btnClass}`}
                  onClick={() => pushKey(k)}
                >
                  {k}
                </button>
              ))}
              <button
                type="button"
                className={`col-span-2 flex min-h-[4.25rem] items-center justify-center rounded-2xl text-xl font-bold touch-manipulation active:scale-[0.97] ${btnClass}`}
                onClick={() => setWeightDraft((w) => w.slice(0, -1))}
              >
                ←
              </button>
              <button
                type="button"
                className={`flex min-h-[4.25rem] items-center justify-center rounded-2xl text-xl font-bold touch-manipulation active:scale-[0.97] ${btnClass}`}
                onClick={() => setWeightDraft('')}
              >
                C
              </button>
            </div>
            <button
              type="button"
              data-testid="retail-fruit-add"
              className="min-h-[4.25rem] rounded-2xl bg-emerald-600 text-lg font-bold text-white touch-manipulation active:scale-[0.99]"
              onClick={confirm}
            >
              {labels.add}
              {total != null ? ` · €${total.toFixed(2)}` : ''}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}