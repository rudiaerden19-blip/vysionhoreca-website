/**
 * Vast contract — werkende Verkoopprijs (dec 2026): OSK bij tik, naam/prijs velden, hoofdletter.
 */
import fs from 'fs'
import path from 'path'

const ROOT = process.cwd()

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8')
}

describe('retail verkoopprijs sacred contract', () => {
  const dialog = read('src/components/retail-kassa/RetailPriceFixDialog.tsx')
  const adminOsk = read('src/lib/retail-admin-osk-field.ts')
  const typing = read('src/lib/retail-price-fix-typing.ts')
  const keyboard = read('src/lib/retail-system-keyboard.ts')
  const oskContext = read('src/lib/kassa-azerty-osk-context.tsx')
  const oskProvider = read('src/components/kassa/KassaAzertyOskProvider.tsx')
  const pos = read('src/components/retail-kassa/RetailKassaPosClient.tsx')

  it('popup: geen auto-open OSK, wel touch-handlers en osk-next root', () => {
    expect(dialog).toContain('useRetailPriceFixOskFieldHandlers')
    expect(dialog).not.toContain('useLayoutEffect')
    expect(dialog).toContain('data-osk-next="true"')
    expect(dialog).toContain('data-testid="retail-price-fix-osk-root"')
    expect(dialog).not.toMatch(/retail-price-fix-name[\s\S]{0,400}data-kassa-osk-force/)
  })

  it('AZERTY koppelt actief veld na tik (naam én prijs)', () => {
    expect(oskContext).toMatch(/bindActiveField:\s*\(el:/)
    expect(oskProvider).toMatch(/const bindActiveField = useCallback/)
    expect(adminOsk).toMatch(/useRetailPriceFixOskFieldHandlers[\s\S]*bindActiveField/)
    expect(adminOsk).toMatch(/focusRetailInputWithoutSystemKeyboard\(field, \{ bindOsk \}\)/)
    expect(adminOsk).toMatch(/else bindOsk\?\.\(field\)/)
    expect(keyboard).toMatch(/opts\?\.bindOsk\?\.\(el\)/)
    expect(keyboard).not.toContain("dispatchEvent(new FocusEvent('focusin'")
  })

  it('touch veldwissel in osk-next hergebruikt attachField', () => {
    expect(oskProvider).toContain('attachField(active)')
    expect(oskProvider).not.toMatch(
      /if \(isKassaAzertyOskTextTarget\(active\)\) \{\s*activeRef\.current = active\s*;/,
    )
  })

  it('productnaam: hoofdletter aan start bij typen en opslaan', () => {
    expect(typing).toContain('export function retailProductNameLeadingCapital')
    expect(dialog).toContain('retailProductNameLeadingCapital')
    expect(pos).toMatch(
      /savePriceFix[\s\S]*retailProductNameLeadingCapital\(nameRaw\.trim\(\)\)/,
    )
  })

  it('typen in popup: wedge laat toetsen door zolang verkoopprijs open is', () => {
    const start = pos.indexOf('const onKey = (e: KeyboardEvent) => {')
    const end = pos.indexOf("window.addEventListener('keydown', onKey, true)", start)
    const block = pos.slice(start, end)
    expect(block).toMatch(
      /if \(articleSearchActiveRef\.current\) return\s+if \(retailPriceFixTypingOwnsKeyboard\(priceFixOpenRef\.current\)\) return/,
    )
    const guard = block.indexOf('retailPriceFixTypingOwnsKeyboard(priceFixOpenRef.current)')
    const afterGuard = block.slice(guard, guard + 120)
    expect(afterGuard).not.toContain('preventDefault')
    expect(afterGuard).not.toContain('pushKeyboardEvent')
  })

  it('state naam/prijs blijft in de dialog', () => {
    expect(pos).not.toContain('setPriceFixName')
    expect(pos).not.toContain('setPriceFixValue')
    expect(pos).toContain('<RetailPriceFixDialog')
  })
})