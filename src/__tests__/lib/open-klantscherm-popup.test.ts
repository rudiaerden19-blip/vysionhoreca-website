import {
  clearKlantschermPopupRef,
  klantschermPopupWindowName,
  probeKlantschermPopup,
} from '@/lib/open-klantscherm-popup'

describe('open-klantscherm-popup', () => {
  it('stabiele popup-naam per tenant', () => {
    expect(klantschermPopupWindowName('mariamsmarket')).toBe('vysion_klantscherm_mariamsmarket')
    expect(klantschermPopupWindowName('  demo  ')).toBe('vysion_klantscherm_demo')
  })

  it('probe opent geen leeg venster (geen window.open)', () => {
    const open = jest.fn()
    const prev = global.window
    // @ts-expect-error test stub
    global.window = { open } as Window & typeof globalThis
    try {
      clearKlantschermPopupRef('t')
      expect(probeKlantschermPopup('t')).toBeNull()
      expect(open).not.toHaveBeenCalled()
    } finally {
      global.window = prev
    }
  })
})