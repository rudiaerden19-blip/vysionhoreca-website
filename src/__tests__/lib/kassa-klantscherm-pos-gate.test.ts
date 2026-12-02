import { retailKlantschermBroadcastEnabled } from '@/lib/kassa-klantscherm-pos-gate'

describe('retailKlantschermBroadcastEnabled', () => {
  it('uit zonder winkelkassa-module', () => {
    expect(retailKlantschermBroadcastEnabled(false, {})).toBe(false)
  })

  it('aan op retail tenzij superadmin klantscherm uit', () => {
    expect(retailKlantschermBroadcastEnabled(true, null)).toBe(true)
    expect(
      retailKlantschermBroadcastEnabled(
        true,
        { sm_inst_klantscherm: false, 'retail-kassa': true },
      ),
    ).toBe(false)
    expect(retailKlantschermBroadcastEnabled(true, { kassa: true })).toBe(true)
  })
})