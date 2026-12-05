import { wedgeCharFromKeyboardEvent } from '@/lib/retail-barcode-wedge'

/**
 * Gedeelde barcode-normalisatie (retail product intake + admin producten).
 * Scan → zichtbaar vak: zie `.cursor/rules/retail-product-barcode-sacred.mdc`
 */
export function normalizeRetailProductBarcode(raw: string): string {
  return raw.replace(/\s/g, '').trim()
}

function isRetailBarcodeField(
  el: EventTarget | null,
  barcodeFields: ReadonlyArray<EventTarget | null>,
): boolean {
  return barcodeFields.some((field) => field != null && field === el)
}

const BARCODE_CAPTURE_SKIP_INPUT = new Set([
  'hidden',
  'checkbox',
  'radio',
  'file',
  'button',
  'submit',
  'reset',
])

/** Ander invulveld dan barcode (voorraad, verpakking, naam, …). */
export function retailBarcodeBlocksCapture(
  el: EventTarget | null,
  barcodeFields: ReadonlyArray<EventTarget | null>,
): boolean {
  if (el == null) return false
  if (isRetailBarcodeField(el, barcodeFields)) return false
  if (el instanceof HTMLSelectElement) return !el.disabled
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return false
  if (el.disabled) return false
  if (el.getAttribute('aria-hidden') === 'true') return false
  if (el.getAttribute('data-osk-ignore') === 'true') return false
  if (el instanceof HTMLInputElement) {
    const type = (el.type || 'text').toLowerCase()
    if (BARCODE_CAPTURE_SKIP_INPUT.has(type)) return false
  }
  return true
}

/**
 * Scan hoort in het barcodevak.
 * Typen in naam, voorraad of verpakking mag nooit naar de scanner-listener.
 */
export function retailBarcodeFieldOwnsKey(
  target: EventTarget | null,
  barcodeFields: ReadonlyArray<EventTarget | null>,
): boolean {
  if (isRetailBarcodeField(target, barcodeFields)) return true
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return false
  if (target instanceof HTMLElement && target.isContentEditable) return false
  return true
}

/**
 * Mag deze toets naar de scanner-listener (niet naar het actieve veld)?
 * Checkt activeElement én target — OSK/tablet stuurt soms keydown naar body.
 */
export function retailBarcodeCaptureAllowed(
  target: EventTarget | null,
  activeElement: Element | null,
  barcodeFields: ReadonlyArray<EventTarget | null>,
  scanListening: boolean,
): boolean {
  if (retailBarcodeBlocksCapture(activeElement, barcodeFields)) return false
  if (retailBarcodeBlocksCapture(target, barcodeFields)) return false
  if (isRetailBarcodeField(activeElement, barcodeFields) || isRetailBarcodeField(target, barcodeFields)) {
    return true
  }
  if (scanListening) return true
  return retailBarcodeFieldOwnsKey(target, barcodeFields)
}

export type RetailBarcodeKey =
  | { kind: 'ignore' }
  | { kind: 'commit' }
  | { kind: 'char'; char: string }

/** Cijfers van een US-scanner, ook als het scherm AZERTY is. */
export function retailBarcodeKeyFromEvent(
  e: Pick<KeyboardEvent, 'code' | 'key' | 'shiftKey' | 'altKey'>,
): RetailBarcodeKey {
  if (e.altKey) return { kind: 'ignore' }
  if (e.key === 'Enter' || e.key === 'NumpadEnter' || e.key === 'Tab') return { kind: 'commit' }
  const ch = wedgeCharFromKeyboardEvent(e)
  if (!ch) return { kind: 'ignore' }
  return { kind: 'char', char: ch }
}

export function appendRetailBarcodeScan(current: string, char: string, replace: boolean): string {
  const next = replace ? char : `${current}${char}`
  return normalizeRetailProductBarcode(next)
}

export function retailBarcodeMatchKey(raw: string): string {
  const trimmed = normalizeRetailProductBarcode(raw)
  const digits = trimmed.replace(/\D/g, '')
  return digits.length >= 8 ? digits : trimmed
}
