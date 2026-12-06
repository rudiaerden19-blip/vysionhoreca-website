import {
  kassaSeasonalSleighAlreadyPlayed,
  kassaSeasonalSleighEnabledForTenant,
  kassaSeasonalSleighShouldOpenQuickMenu,
  markKassaSeasonalSleighPlayed,
  normalizeKassaSleighTenantKey,
} from '@/lib/kassa-seasonal-sleigh'

describe('kassa-seasonal-sleigh', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('normalizes tenant slug', () => {
    expect(normalizeKassaSleighTenantKey('mariams-market')).toBe('mariamsmarket')
    expect(normalizeKassaSleighTenantKey('mirams-market')).toBe('miramsmarket')
  })

  it('enabled for all tenants by default', () => {
    expect(kassaSeasonalSleighEnabledForTenant('mirams-market')).toBe(true)
    expect(kassaSeasonalSleighEnabledForTenant('demo-frituur')).toBe(true)
    expect(kassaSeasonalSleighEnabledForTenant('the-lagoon')).toBe(true)
  })

  it('opt-out via tenant_settings flag false', () => {
    expect(kassaSeasonalSleighEnabledForTenant('other', false)).toBe(false)
    expect(kassaSeasonalSleighEnabledForTenant('other', true)).toBe(true)
    expect(kassaSeasonalSleighEnabledForTenant('other', null)).toBe(true)
  })

  it('speelt slechts één keer per tenant (localStorage, ook na nieuw tabblad)', () => {
    expect(kassaSeasonalSleighAlreadyPlayed('mirams-market')).toBe(false)
    expect(kassaSeasonalSleighShouldOpenQuickMenu('mirams-market')).toBe(true)
    markKassaSeasonalSleighPlayed('mirams-market')
    expect(kassaSeasonalSleighAlreadyPlayed('mirams-market')).toBe(true)
    expect(kassaSeasonalSleighShouldOpenQuickMenu('mirams-market')).toBe(false)
    expect(kassaSeasonalSleighAlreadyPlayed('mirams-market')).toBe(true)
  })
})