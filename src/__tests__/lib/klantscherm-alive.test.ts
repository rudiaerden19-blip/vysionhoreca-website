import {
  isKlantschermAliveRecently,
  klantschermAliveStorageKey,
  writeKlantschermAlive,
} from '@/lib/klantscherm-alive'

describe('klantscherm-alive', () => {
  const tenant = 'mirams-market'

  beforeEach(() => {
    sessionStorage.clear()
  })

  it('detects recent alive ping', () => {
    writeKlantschermAlive(tenant)
    expect(klantschermAliveStorageKey(tenant)).toContain('mirams-market')
    expect(isKlantschermAliveRecently(tenant, 30_000)).toBe(true)
  })

  it('ignores stale ping', () => {
    sessionStorage.setItem(klantschermAliveStorageKey(tenant), String(Date.now() - 60_000))
    expect(isKlantschermAliveRecently(tenant, 20_000)).toBe(false)
  })
})