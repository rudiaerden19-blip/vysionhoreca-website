import fs from 'fs'
import path from 'path'
import { retailPriceFixTypingOwnsKeyboard } from '@/lib/retail-price-fix-typing'

const POS = path.join(process.cwd(), 'src/components/retail-kassa/RetailKassaPosClient.tsx')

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

  it('naam en prijs blijven gewone invulvelden', () => {
    const src = fs.readFileSync(POS, 'utf8')
    const nameAt = src.indexOf('ref={priceFixNameInputRef}')
    const priceAt = src.indexOf('ref={priceFixInputRef}')
    const nameField = src.slice(nameAt, nameAt + 450)
    const priceField = src.slice(priceAt, priceAt + 450)
    expect(nameField).toContain('onChange={(e) => setPriceFixName(e.target.value)}')
    expect(nameField).toContain('data-testid="retail-price-fix-name"')
    expect(nameField).not.toContain('readOnly')
    expect(nameField).not.toContain('disabled')
    expect(priceField).toContain('onChange={(e) => setPriceFixValue(e.target.value)}')
    expect(priceField).toContain('data-testid="retail-price-fix-price"')
    expect(priceField).not.toContain('readOnly')
    expect(priceField).not.toContain('disabled')
  })
})
