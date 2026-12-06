import { retailKassaSeasonalSleighEnabledForTenant } from '@/lib/retail-kassa-seasonal-sleigh'

describe('retail-kassa-seasonal-sleigh', () => {
  it('mirams pilot slugs', () => {
    expect(retailKassaSeasonalSleighEnabledForTenant('mirams-market')).toBe(true)
    expect(retailKassaSeasonalSleighEnabledForTenant('mirams')).toBe(true)
    expect(retailKassaSeasonalSleighEnabledForTenant('demo-frituur')).toBe(false)
  })

  it('settings flag', () => {
    expect(retailKassaSeasonalSleighEnabledForTenant('other', true)).toBe(true)
  })
})