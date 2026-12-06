'use client'

import { useMemo } from 'react'
import type { RetailPosSku } from '@/lib/retail-pos-catalog'
import {
  filterRetailPackNavSkus,
  type RetailPackNav,
} from '@/lib/retail-fruit-weight'

export function RetailPackNavPickDialog({
  packNav,
  open,
  skus,
  labels,
  btnClass,
  onClose,
  onPick,
}: {
  packNav: RetailPackNav
  open: boolean
  skus: RetailPosSku[]
  labels: {
    title: string
    empty: string
    pricePack: string
  }
  btnClass: string
  onClose: () => void
  onPick: (sku: RetailPosSku) => void
}) {
  const packSkus = useMemo(
    () => filterRetailPackNavSkus(skus, packNav),
    [skus, packNav],
  )

  if (!open) return null

  const dialogTestId =
    packNav === 'snacks_diepvries'
      ? 'retail-snacks-diepvries-dialog'
      : 'retail-diepvries-dialog'

  return (
    <div
      className="fixed inset-0 z-[142] flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      data-testid={dialogTestId}
    >
      <div className="flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#2a241e] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <h2 className="text-lg font-bold text-white">{labels.title}</h2>
          <button
            type="button"
            className={`rounded-xl px-3 py-2 text-sm font-semibold ${btnClass}`}
            onClick={onClose}
          >
            ✕
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {packSkus.length === 0 ? (
            <p className="px-3 py-10 text-center text-sm text-white/75">{labels.empty}</p>
          ) : (
            <ul className="grid grid-cols-4 gap-2 sm:gap-2.5">
              {packSkus.map((sku) => (
                <li key={sku.lineKey} className="min-w-0">
                  <button
                    type="button"
                    data-testid={`retail-${packNav}-pick-${sku.productId}`}
                    className="flex h-full min-h-[4.5rem] w-full flex-col items-start justify-between gap-1 rounded-xl border border-white/10 px-2.5 py-3 text-left touch-manipulation hover:bg-white/5 active:bg-white/10"
                    onClick={() => onPick(sku)}
                  >
                    <span className="line-clamp-3 w-full text-sm font-bold leading-snug text-white sm:text-[15px]">
                      {sku.name}
                    </span>
                    <span className="w-full text-xs tabular-nums text-emerald-300 sm:text-sm">
                      €{sku.price.toFixed(2)} {labels.pricePack}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

/** @deprecated gebruik RetailPackNavPickDialog met packNav="diepvries" */
export function RetailDiepvriesPickDialog(
  props: Omit<Parameters<typeof RetailPackNavPickDialog>[0], 'packNav'>,
) {
  return <RetailPackNavPickDialog packNav="diepvries" {...props} />
}