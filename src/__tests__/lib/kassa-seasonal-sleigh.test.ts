import {
  kassaSeasonalSleighEnabledForTenant,
  normalizeKassaSleighTenantKey,
} from '@/lib/kassa-seasonal-sleigh'

describe('kassa-seasonal-sleigh', () => {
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
})