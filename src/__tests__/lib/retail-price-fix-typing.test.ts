import fs from 'fs'
import path from 'path'
import {
  initialRetailPriceFixName,
  retailPriceFixTypingOwnsKeyboard,
  retailProductNameLeadingCapital,
} from '@/lib/retail-price-fix-typing'

const POS = path.join(process.cwd(), 'src/components/retail-kassa/RetailKassaPosClient.tsx')
const DIALOG = path.join(process.cwd(), 'src/components/retail-kassa/RetailPriceFixDialog.tsx')

function keydownBlock(src: string): string {
  const start = src.indexOf('const onKey = (e: KeyboardEvent) => {')
  const end = src.indexOf("window.addEventListener('keydown', onKey, true)", start)
  return src.slice(start, end)
}

describe('retail verkoopprijs typen', () => {
  it('geeft het toetsenbord aan naam en prijs zolang het venster open is', () => {
    expect(retailPriceFixTypingOwnsKeyboard(true)).toBe(true)
    expect(retailPriceFixTypingOwnsKeyboard(false)).toBe(false)
  })

  it('de kassa laat die toetsen door en stuurt ze niet naar de scanner', () => {
    const src = fs.readFileSync(POS, 'utf8')
    const block = keydownBlock(src)
    expect(block).toMatch(
      /if \(articleSearchActiveRef\.current\) return\s+if \(retailPriceFixTypingOwnsKeyboard\(priceFixOpenRef\.current\)\) return/,
    )
    expect(block).not.toMatch(/priceFixOpenRef\.current\)\s*\{/)
    const guard = block.indexOf('retailPriceFixTypingOwnsKeyboard(priceFixOpenRef.current)')
    const afterGuard = block.slice(guard, guard + 80)
    expect(afterGuard).not.toContain('preventDefault')
    expect(afterGuard).not.toContain('pushKeyboardEvent')
    expect(afterGuard).not.toContain('stopPropagation')
  })

  it('naam en prijs blijven gewone invulvelden in de retail-popup', () => {
    const dialog = fs.readFileSync(DIALOG, 'utf8')
    const nameAt = dialog.indexOf('data-testid="retail-price-fix-name"')
    const priceAt = dialog.indexOf('data-testid="retail-price-fix-price"')
    const nameField = dialog.slice(nameAt, nameAt + 500)
    const priceField = dialog.slice(priceAt, priceAt + 500)
    expect(nameField).toContain('retailProductNameLeadingCapital')
    expect(nameField).not.toContain('readOnly')
    expect(nameField).not.toContain('disabled')
    expect(priceField).toContain('onChange={(e) => setPrice(e.target.value)}')
    expect(priceField).toMatch(/inputMode="none"|oskField/)
    expect(priceField).not.toContain('readOnly')
    expect(priceField).not.toContain('disabled')
    expect(dialog).toContain('useRetailPriceFixOskFieldHandlers')
    const adminOsk = fs.readFileSync(
      path.join(process.cwd(), 'src/lib/retail-admin-osk-field.ts'),
      'utf8',
    )
    expect(adminOsk).toMatch(/useRetailPriceFixOskFieldHandlers[\s\S]*bindActiveField/)
    expect(dialog).not.toContain('useLayoutEffect')
    expect(dialog).toContain('data-osk-next="true"')
  })

  it('een letter tekent alleen de popup, niet de hele kassa', () => {
    const pos = fs.readFileSync(POS, 'utf8')
    expect(pos).not.toContain('setPriceFixName')
    expect(pos).not.toContain('setPriceFixValue')
    expect(pos).toContain('<RetailPriceFixDialog')
    const horeca = path.join(process.cwd(), 'src/app/shop/[tenant]/admin/kassa/page.tsx')
    const horecaSrc = fs.readFileSync(horeca, 'utf8')
    expect(horecaSrc).not.toContain('RetailPriceFixDialog')
    expect(horecaSrc).not.toContain('retailPriceFixTypingOwnsKeyboard')
  })

  it('een kale EAN is geen ingevulde naam', () => {
    expect(initialRetailPriceFixName('EAN 7777777')).toBe('')
    expect(initialRetailPriceFixName('Cola')).toBe('Cola')
  })

  it('productnaam start met hoofdletter', () => {
    expect(retailProductNameLeadingCapital('coca cola')).toBe('Coca cola')
    expect(retailProductNameLeadingCapital('Coca cola')).toBe('Coca cola')
    expect(retailProductNameLeadingCapital('')).toBe('')
  })
})
