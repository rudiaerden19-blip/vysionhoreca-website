import { wedgeCharFromKeyboardEvent } from '@/lib/retail-barcode-wedge'

/**
 * Gedeelde barcode-normalisatie (retail product intake + admin producten).
 * Scan → zichtbaar vak: zie `.cursor/rules/retail-product-barcode-sacred.mdc`
 */
export function normalizeRetailProductBarcode(raw: string): string {
  return raw.replace(/\s/g, '').trim()
}

/**
 * Scan hoort in het barcodevak.
 * Typen in naam of prijs blijft daar: alleen het barcodevak, of géén tekstveld, vangt de scan.
 */
export function retailBarcodeFieldOwnsKey(
  target: EventTarget | null,
  barcodeFields: ReadonlyArray<EventTarget | null>,
): boolean {
  if (barcodeFields.some((field) => field != null && field === target)) return true
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return false
  if (target instanceof HTMLElement && target.isContentEditable) return false
  return true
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
