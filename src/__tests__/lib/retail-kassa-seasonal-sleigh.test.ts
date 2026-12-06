import { retailKassaSeasonalSleighEnabledForTenant } from '@/lib/retail-kassa-seasonal-sleigh'

describe('retail-kassa-seasonal-sleigh re-export', () => {
  it('delegates to shared helper', () => {
    expect(retailKassaSeasonalSleighEnabledForTenant('any')).toBe(true)
    expect(retailKassaSeasonalSleighEnabledForTenant('any', false)).toBe(false)
  })
})