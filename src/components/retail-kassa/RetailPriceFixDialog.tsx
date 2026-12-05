'use client'

import { useEffect, useLayoutEffect, useState, type RefObject } from 'react'
import { useLanguage } from '@/i18n'
import { kassaLayoutChromeBtnClass, kassaLayoutPlateBgClass } from '@/lib/kassa-layout-chrome'
import { KASSA_POS_BTN_SHAPE, KASSA_POS_FIELD, KASSA_POS_RULE_BLACK } from '@/lib/kassa-pos-surface'
import { initialRetailPriceFixName } from '@/lib/retail-price-fix-typing'
import { focusRetailInputWithoutSystemKeyboard } from '@/lib/retail-system-keyboard'
import type { RetailPosSku } from '@/lib/retail-kassa-pos'
import type { KassaUiLayoutId } from '@/lib/kassa-ui-layout'

/**
 * Naam en prijs leven alleen hier.
 * Elke toets mag de rest van de kassa niet opnieuw tekenen, anders komt het teken te laat.
 */
export function RetailPriceFixDialog({
  sku,
  suggestedName,
  saving,
  kassaLayout,
  nameInputRef,
  priceInputRef,
  nameMirrorRef,
  onCancel,
  onSave,
}: {
  sku: RetailPosSku
  suggestedName: string | null
  saving: boolean
  kassaLayout: KassaUiLayoutId
  nameInputRef: RefObject<HTMLInputElement>
  priceInputRef: RefObject<HTMLInputElement>
  nameMirrorRef: { current: string }
  onCancel: () => void
  onSave: (name: string, priceRaw: string) => void
}) {
  const { t } = useLanguage()
  const [name, setName] = useState(() => initialRetailPriceFixName(sku.name))
  const [price, setPrice] = useState('')
  nameMirrorRef.current = name

  useLayoutEffect(() => {
    const nameEmpty = initialRetailPriceFixName(sku.name) === ''
    const el = nameEmpty ? nameInputRef.current : priceInputRef.current
    if (el) focusRetailInputWithoutSystemKeyboard(el)
  }, [nameInputRef, priceInputRef, sku.name])

  useEffect(() => {
    const better = suggestedName?.trim()
    if (!better || /^EAN\s+\d+$/i.test(better)) return
    setName((cur) => {
      const typed = cur.trim()
      if (typed && !/^EAN\s+\d+$/i.test(typed)) return cur
      return better
    })
  }, [suggestedName])

  return (
    <div className="fixed inset-0 z-[135] flex items-center justify-center bg-black/70 p-4">
      <div
        className={`w-full max-w-md space-y-4 p-6 sm:max-w-lg ${KASSA_POS_BTN_SHAPE} ${kassaLayoutPlateBgClass(kassaLayout)} border ${KASSA_POS_RULE_BLACK}`}
      >
        <p className="text-xl font-bold text-white">{t('retailKassaPage.priceFixTitle')}</p>
        {sku.barcode ? (
          <p className="text-sm text-white/70">
            {t('retailKassaPage.unknownScanBarcode')}:{' '}
            <span className="font-mono tabular-nums text-white/90">{sku.barcode}</span>
          </p>
        ) : null}
        <label className="block space-y-1.5">
          <span className="text-sm font-semibold text-white/90">{t('retailKassaPage.unknownScanName')}</span>
          <input
            ref={nameInputRef}
            data-testid="retail-price-fix-name"
            data-no-capitalize="true"
            type="text"
            inputMode="none"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={`w-full px-4 py-3 text-base text-[#f0f0f0] placeholder:text-white/45 focus:outline-none ${KASSA_POS_FIELD}`}
            placeholder={t('retailKassaPage.unknownScanNamePlaceholder')}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-semibold text-white/90">{t('retailKassaPage.unknownScanPrice')}</span>
          <input
            ref={priceInputRef}
            data-testid="retail-price-fix-price"
            data-no-capitalize="true"
            type="text"
            inputMode="none"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className={`w-full px-4 py-3 text-base tabular-nums text-[#f0f0f0] placeholder:text-white/45 focus:outline-none ${KASSA_POS_FIELD}`}
            placeholder="0,00"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </label>
        <div className="flex gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className={`flex-1 py-3 font-bold ${kassaLayoutChromeBtnClass(kassaLayout, false)}`}
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => onSave(name, price)}
            className={`flex-1 py-3 font-bold ${kassaLayoutChromeBtnClass(kassaLayout, true)}`}
          >
            {saving ? t('retailKassaPage.paying') : t('retailKassaPage.priceFixSave')}
          </button>
        </div>
      </div>
    </div>
  )
}
