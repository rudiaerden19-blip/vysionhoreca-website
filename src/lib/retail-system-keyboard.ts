/**
 * Retail-kassa: het schermtoetsenbord mag niet opengaan bij een tik op een veld.
 * Een fysiek toetsenbord blijft wel typen. Het schermtoetsenbord komt alleen
 * via de knop «Toetsenbord» bovenaan.
 */
export function retailTouchShouldSuppressSystemKeyboard(pointerType: string): boolean {
  return pointerType === 'touch' || pointerType === 'pen'
}

export function focusRetailInputWithoutSystemKeyboard(
  el: HTMLInputElement | HTMLTextAreaElement,
): void {
  const restoreReadOnly = el.readOnly
  el.readOnly = true
  el.setAttribute('inputmode', 'none')
  try {
    el.focus({ preventScroll: true })
  } catch {
    el.focus()
  }
  window.requestAnimationFrame(() => {
    el.readOnly = restoreReadOnly
    el.setAttribute('inputmode', 'none')
  })
}
