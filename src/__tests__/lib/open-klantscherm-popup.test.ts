import { klantschermPopupWindowName } from '@/lib/open-klantscherm-popup'

describe('open-klantscherm-popup', () => {
  it('stabiele popup-naam per tenant', () => {
    expect(klantschermPopupWindowName('mariamsmarket')).toBe('vysion_klantscherm_mariamsmarket')
    expect(klantschermPopupWindowName('  demo  ')).toBe('vysion_klantscherm_demo')
  })
})