/**
 * Retail-kassa: het schermtoetsenbord mag niet opengaan bij een tik op een veld.
 * Een fysiek toetsenbord blijft wel typen. Het schermtoetsenbord komt alleen
 * via de knop «Toetsenbord» bovenaan.
 */
export function retailTouchShouldSuppressSystemKeyboard(pointerType: string): boolean {
  return pointerType === 'touch' || pointerType === 'pen'
}

export type RetailOskFieldBinder = (el: HTMLInputElement | HTMLTextAreaElement) => void

export function focusRetailInputWithoutSystemKeyboard(
  el: HTMLInputElement | HTMLTextAreaElement,
  opts?: { bindOsk?: RetailOskFieldBinder },
): void {
  const restoreReadOnly = el.readOnly
  el.readOnly = true
  el.setAttribute('inputmode', 'none')
  try {
    el.focus({ preventScroll: true })
  } catch {
    el.focus()
  }
  el.readOnly = restoreReadOnly
  el.setAttribute('inputmode', 'none')
  if (document.activeElement === el) {
    opts?.bindOsk?.(el)
  }
}
