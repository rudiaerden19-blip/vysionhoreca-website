import {
  normalizeRetailSleighTenantKey,
  retailKassaSeasonalSleighEnabledForTenant,
} from '@/lib/retail-kassa-seasonal-sleigh'

describe('retail-kassa-seasonal-sleigh', () => {
  it('normalizes tenant slug', () => {
    expect(normalizeRetailSleighTenantKey('mariams-market')).toBe('mariamsmarket')
    expect(normalizeRetailSleighTenantKey('mirams-market')).toBe('miramsmarket')
  })

  it('mariams / mirams market pilot slugs', () => {
    expect(retailKassaSeasonalSleighEnabledForTenant('mirams-market')).toBe(true)
    expect(retailKassaSeasonalSleighEnabledForTenant('mariamsmarket')).toBe(true)
    expect(retailKassaSeasonalSleighEnabledForTenant('mariams-market')).toBe(true)
    expect(retailKassaSeasonalSleighEnabledForTenant('demo-frituur')).toBe(false)
  })

  it('settings flag', () => {
    expect(retailKassaSeasonalSleighEnabledForTenant('other', true)).toBe(true)
  })
})