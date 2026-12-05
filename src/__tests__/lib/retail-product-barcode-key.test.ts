/**
 * Bevroren contract: retail Nieuw product — scan in het barcodevak (dec 2026).
 * Wijzig alleen na expliciete ontgrendeling + update deze test.
 */
import fs from 'fs'
import path from 'path'
import {
  appendRetailBarcodeScan,
  retailBarcodeCaptureAllowed,
  retailBarcodeFieldOwnsKey,
  retailBarcodeKeyFromEvent,
} from '@/lib/retail-product-intake'

const PRODUCTEN = path.join(process.cwd(), 'src/app/shop/[tenant]/admin/producten/page.tsx')
const INTAKE = path.join(process.cwd(), 'src/app/shop/[tenant]/admin/producten/intake/page.tsx')
const HORECA = path.join(process.cwd(), 'src/app/shop/[tenant]/admin/kassa/page.tsx')
const INTAKE_LIB = path.join(process.cwd(), 'src/lib/retail-product-intake.ts')

function keydownBlock(src: string, anchor: string): string {
  const start = src.indexOf(anchor)
  expect(start).toBeGreaterThan(-1)
  const end = src.indexOf("window.addEventListener('keydown', onKey, true)", start)
  return src.slice(start, end + "window.addEventListener('keydown', onKey, true)".length)
}

describe('retail product barcode scan (frozen)', () => {
  it('zet een AZERTY-scanner om naar cijfers', () => {
    expect(
      retailBarcodeKeyFromEvent({
        code: 'Digit1',
        key: '&',
        shiftKey: false,
        altKey: false,
      }),
    ).toEqual({ kind: 'char', char: '1' })
    expect(
      retailBarcodeKeyFromEvent({
        code: 'Digit7',
        key: '/',
        shiftKey: false,
        altKey: false,
      }),
    ).toEqual({ kind: 'char', char: '7' })
  })

  it('laat naam en prijs met rust', () => {
    const name = document.createElement('input')
    const barcode = document.createElement('input')
    expect(retailBarcodeFieldOwnsKey(name, [barcode])).toBe(false)
    expect(retailBarcodeFieldOwnsKey(barcode, [barcode])).toBe(true)
    expect(retailBarcodeFieldOwnsKey(document.body, [barcode])).toBe(true)
  })

  it('blokkeert scanner niet als voorraad of verpakking focus heeft', () => {
    const barcode = document.createElement('input')
    const stock = document.createElement('input')
    document.body.appendChild(stock)
    stock.focus()
    expect(
      retailBarcodeCaptureAllowed(document.body, stock, [barcode], false),
    ).toBe(false)
    expect(
      retailBarcodeCaptureAllowed(document.body, stock, [barcode], true),
    ).toBe(false)
    expect(retailBarcodeCaptureAllowed(document.body, document.body, [barcode], false)).toBe(
      true,
    )
    stock.remove()
  })

  it('een nieuwe scan vervangt de vorige code, tekens erna plakken eraan', () => {
    expect(appendRetailBarcodeScan('5412', '8', true)).toBe('8')
    expect(appendRetailBarcodeScan('8', '7', false)).toBe('87')
  })

  it('lib gebruikt wedgeCharFromKeyboardEvent voor AZERTY', () => {
    const lib = fs.readFileSync(INTAKE_LIB, 'utf8')
    expect(lib).toContain('wedgeCharFromKeyboardEvent')
    expect(lib).toContain('retailBarcodeFieldOwnsKey')
    expect(lib).toContain('appendRetailBarcodeScan')
  })

  it('Nieuw product: scan vult formData.barcode, niet alleen het verborgen veld', () => {
    const src = fs.readFileSync(PRODUCTEN, 'utf8')
    const block = keydownBlock(src, 'const onKey = (e: KeyboardEvent) => {')
    expect(src).toContain('if (!modalOpen || !isRetailForm) return')
    expect(block).toContain('retailBarcodeCaptureAllowed(')
    expect(block).toContain('document.activeElement')
    expect(block).toContain('productBarcodeScanActive')
    expect(block).toContain('productBarcodeInputRef.current')
    expect(block).toContain('retailBarcodeKeyFromEvent(e)')
    expect(block).toContain('appendRetailBarcodeScan')
    expect(block).toContain('barcode: appendRetailBarcodeScan')
    expect(block).toMatch(/fresh && \(prev\.barcode \|\| ''\)\.length > 0/)
    expect(src).toContain('ref={productBarcodeInputRef}')
    expect(src).toContain('data-testid="retail-product-barcode"')
    const barcodeAt = src.indexOf('data-testid="retail-product-barcode"')
    const field = src.slice(barcodeAt, barcodeAt + 420)
    expect(field).toContain('inputMode="none"')
    expect(field).toContain('value={formData.barcode')
    expect(src).toContain('requestAnimationFrame(() => productBarcodeInputRef.current?.focus')
    expect(src).not.toMatch(/setFormData\([^)]*barcode:[^)]*productBarcodeScanRef/)
  })

  it('product intake: scan vult setBarcode in het zichtbare vak', () => {
    const src = fs.readFileSync(INTAKE, 'utf8')
    const block = keydownBlock(src, 'const onKey = (e: KeyboardEvent) => {')
    expect(block).toContain('barcodeInputRef.current')
    expect(block).toContain('retailBarcodeKeyFromEvent(e)')
    expect(block).toContain('appendRetailBarcodeScan')
    expect(block).toContain('setBarcode((prev)')
    expect(src).toContain('ref={barcodeInputRef}')
    expect(src).toContain('data-testid="retail-product-barcode"')
    const barcodeAt = src.indexOf('data-testid="retail-product-barcode"')
    const field = src.slice(barcodeAt, barcodeAt + 280)
    expect(field).toContain('inputMode="none"')
    expect(field).toContain('value={barcode}')
  })

  it('horeca-kassa en retail-kassa POS zijn niet mee gewijzigd', () => {
    const horeca = fs.readFileSync(HORECA, 'utf8')
    expect(horeca).not.toContain('retailBarcodeFieldOwnsKey')
    expect(horeca).not.toContain('retail-product-barcode')
    const retailPos = fs.readFileSync(
      path.join(process.cwd(), 'src/components/retail-kassa/RetailKassaPosClient.tsx'),
      'utf8',
    )
    expect(retailPos).not.toContain('retailBarcodeKeyFromEvent')
    expect(retailPos).not.toContain('data-testid="retail-product-barcode"')
  })
})