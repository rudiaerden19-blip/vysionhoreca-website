import { kassaKlantschermBroadcastEnabled } from '@/lib/kassa-klantscherm-pos-gate'

describe('kassaKlantschermBroadcastEnabled', () => {
  it('uit zonder submenu', () => {
    expect(kassaKlantschermBroadcastEnabled(false, true)).toBe(false)
  })

  it('aan bij submenu en DB niet expliciet uit', () => {
    expect(kassaKlantschermBroadcastEnabled(true, false)).toBe(false)
    expect(kassaKlantschermBroadcastEnabled(true, undefined)).toBe(true)
    expect(kassaKlantschermBroadcastEnabled(true, true)).toBe(true)
  })
})