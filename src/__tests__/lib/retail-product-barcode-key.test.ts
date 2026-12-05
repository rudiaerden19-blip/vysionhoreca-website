import {
  appendRetailBarcodeScan,
  retailBarcodeFieldOwnsKey,
  retailBarcodeKeyFromEvent,
} from '@/lib/retail-product-intake'

describe('retail barcode in nieuw product', () => {
  it('zet een AZERTY-scanner om naar cijfers', () => {
    expect(
      retailBarcodeKeyFromEvent({
        code: 'Digit1',
        key: '&',
        shiftKey: false,
        altKey: false,
      }),
    ).toEqual({ kind: 'char', char: '1' })
  })

  it('laat naam en prijs met rust', () => {
    const name = document.createElement('input')
    const barcode = document.createElement('input')
    expect(retailBarcodeFieldOwnsKey(name, [barcode])).toBe(false)
    expect(retailBarcodeFieldOwnsKey(barcode, [barcode])).toBe(true)
    expect(retailBarcodeFieldOwnsKey(document.body, [barcode])).toBe(true)
  })

  it('een nieuwe scan vervangt de vorige code, tekens erna plakken eraan', () => {
    expect(appendRetailBarcodeScan('5412', '8', true)).toBe('8')
    expect(appendRetailBarcodeScan('8', '7', false)).toBe('87')
  })
})