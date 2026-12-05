'use client'

import { useKassaAzertyOskChrome } from '@/lib/kassa-azerty-osk-context'
import { KASSA_AZERTY_OSK_TOGGLE_BTN_CLASS } from '@/lib/kassa-azerty-osk'
import { focusRetailInputWithoutSystemKeyboard } from '@/lib/retail-system-keyboard'
import { useLanguage } from '@/i18n'
import type { PointerEvent, FocusEvent } from 'react'

type Props = {
  retailOsk: boolean
  children: React.ReactNode
}

/** Zaak-login retail-kassa: Toetsenbord-knop + touch-focus zonder Windows-OSK. */
export function LoginRetailKassaOskChrome({ retailOsk, children }: Props) {
  const osk = useKassaAzertyOskChrome()
  const { t } = useLanguage()

  if (!retailOsk) return <>{children}</>

  return (
    <>
      {osk?.manualToggleEnabled ? (
        <div className="mb-6 flex justify-end">
          <button
            type="button"
            data-testid="kassa-azerty-osk-toggle"
            className={KASSA_AZERTY_OSK_TOGGLE_BTN_CLASS}
            onClick={() => osk.toggleKeyboard()}
            aria-pressed={osk.keyboardPinned}
          >
            {osk.keyboardPinned ? t('kassaApp.azertyOskHide') : t('kassaApp.azertyOskShow')}
          </button>
        </div>
      ) : null}
      {children}
    </>
  )
}

export function loginRetailOskInputProps(retailOsk: boolean) {
  if (!retailOsk) return {}
  return {
    inputMode: 'none' as const,
    'data-keep-input-mode': 'none' as const,
    autoCapitalize: 'off' as const,
    autoCorrect: 'off' as const,
  }
}

export function useLoginRetailOskFieldHandlers(retailOsk: boolean) {
  const osk = useKassaAzertyOskChrome()

  const onPointerDown = (e: PointerEvent<HTMLInputElement>) => {
    if (!retailOsk) return
    if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return
    focusRetailInputWithoutSystemKeyboard(e.currentTarget)
    window.requestAnimationFrame(() => {
      if (!osk?.visible) osk?.toggleKeyboard()
    })
  }

  const onFocus = (_e: FocusEvent<HTMLInputElement>) => {
    if (!retailOsk) return
    if (!osk?.visible && osk?.manualToggleEnabled) {
      window.requestAnimationFrame(() => {
        if (!osk?.visible) osk?.toggleKeyboard()
      })
    }
  }

  return { onPointerDown, onFocus }
}