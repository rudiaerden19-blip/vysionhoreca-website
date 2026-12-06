'use client'

import type { FocusEvent, PointerEvent } from 'react'
import { useKassaAzertyOskChrome } from '@/lib/kassa-azerty-osk-context'
import {
  focusRetailInputWithoutSystemKeyboard,
  retailTouchShouldSuppressSystemKeyboard,
} from '@/lib/retail-system-keyboard'

/** Tekstvelden in retail-admin / winkelkassa: geen Windows-OSK; Vysion AZERTY via focus. */
export const retailAdminOskInputProps = {
  inputMode: 'none' as const,
  'data-keep-input-mode': 'none' as const,
  autoCapitalize: 'off' as const,
  autoCorrect: 'off' as const,
}

export function useRetailAdminOskFieldHandlers() {
  const osk = useKassaAzertyOskChrome()

  const onPointerDown = (e: PointerEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (!retailTouchShouldSuppressSystemKeyboard(e.pointerType)) return
    focusRetailInputWithoutSystemKeyboard(e.currentTarget)
    window.requestAnimationFrame(() => {
      if (!osk?.visible) osk?.toggleKeyboard()
    })
  }

  const onFocus = (_e: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (!osk?.manualToggleEnabled) return
    window.requestAnimationFrame(() => {
      if (!osk?.visible) osk?.toggleKeyboard()
    })
  }

  return { ...retailAdminOskInputProps, onPointerDown, onFocus }
}

/** Verkoopprijs-popup: AZERTY alleen na tik op naam/prijs — niet bij openen of onFocus. */
export function useRetailPriceFixOskFieldHandlers() {
  const osk = useKassaAzertyOskChrome()
  const bindOsk = osk?.bindActiveField

  const onPointerDown = (e: PointerEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (!retailTouchShouldSuppressSystemKeyboard(e.pointerType)) return
    const field = e.currentTarget
    focusRetailInputWithoutSystemKeyboard(field, { bindOsk })
    window.requestAnimationFrame(() => {
      if (!osk?.visible) osk?.toggleKeyboard()
      else bindOsk?.(field)
    })
  }

  return { ...retailAdminOskInputProps, onPointerDown }
}