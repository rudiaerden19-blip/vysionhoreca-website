import fs from 'fs'
import path from 'path'
import {
  focusRetailInputWithoutSystemKeyboard,
  retailTouchShouldSuppressSystemKeyboard,
} from '@/lib/retail-system-keyboard'

describe('retail schermtoetsenbord', () => {
  it('een tik op een veld opent het schermtoetsenbord niet', () => {
    expect(retailTouchShouldSuppressSystemKeyboard('touch')).toBe(true)
    expect(retailTouchShouldSuppressSystemKeyboard('pen')).toBe(true)
    expect(retailTouchShouldSuppressSystemKeyboard('mouse')).toBe(false)
  })

  it('focust het veld zonder het schermtoetsenbord te laten opengaan', () => {
    const el = document.createElement('input')
    document.body.appendChild(el)
    const focus = jest.spyOn(el, 'focus')
    focusRetailInputWithoutSystemKeyboard(el)
    expect(focus).toHaveBeenCalled()
    expect(el.readOnly).toBe(false)
    expect(el.getAttribute('inputmode')).toBe('none')
    el.remove()
  })

  it('koppelt AZERTY via bindOsk na focus', () => {
    const el = document.createElement('input')
    document.body.appendChild(el)
    const bindOsk = jest.fn()
    focusRetailInputWithoutSystemKeyboard(el, { bindOsk })
    expect(bindOsk).toHaveBeenCalledWith(el)
    el.remove()
  })

  it('blijft in de retail-kassa en raakt de horeca-kassa niet', () => {
    const retail = fs.readFileSync(
      path.join(process.cwd(), 'src/components/retail-kassa/RetailKassaPosClient.tsx'),
      'utf8',
    )
    const horeca = fs.readFileSync(
      path.join(process.cwd(), 'src/app/shop/[tenant]/admin/kassa/page.tsx'),
      'utf8',
    )
    expect(retail).toContain('retailTouchShouldSuppressSystemKeyboard')
    expect(retail).not.toContain("inputmode', 'search'")
    expect(retail).not.toContain("inputMode={articleSearchActive ? 'search'")
    expect(horeca).not.toContain('focusRetailInputWithoutSystemKeyboard')
    expect(horeca).not.toContain('retailTouchShouldSuppressSystemKeyboard')
  })
})
