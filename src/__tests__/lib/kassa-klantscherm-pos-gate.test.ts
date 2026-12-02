import { retailKlantschermBroadcastEnabled } from '@/lib/kassa-klantscherm-pos-gate'

describe('retailKlantschermBroadcastEnabled', () => {
  it('uit zonder winkelkassa-module', () => {
    expect(retailKlantschermBroadcastEnabled(false, {}, true)).toBe(false)
  })

  it('aan op retail-kassa tenzij expliciet uit', () => {
    expect(retailKlantschermBroadcastEnabled(true, null, false)).toBe(false)
    expect(retailKlantschermBroadcastEnabled(true, null, undefined)).toBe(true)
    expect(
      retailKlantschermBroadcastEnabled(
        true,
        { sm_inst_klantscherm: false, 'retail-kassa': true },
        undefined,
      ),
    ).toBe(false)
    expect(retailKlantschermBroadcastEnabled(true, { 'retail-kassa': true }, undefined)).toBe(true)
  })
})