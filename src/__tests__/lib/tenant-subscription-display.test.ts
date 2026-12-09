import {
  isPremiumPlan,
  normalizeSubscriptionPlan,
  resolveTenantCurrentPlan,
  subscriptionMonthlyEurosFromPlan,
} from '@/lib/tenant-subscription-display'

describe('tenant-subscription-display', () => {
  it('behandelt elke tenant als pro', () => {
    expect(normalizeSubscriptionPlan('starter')).toBe('pro')
    expect(normalizeSubscriptionPlan('premium')).toBe('pro')
    expect(isPremiumPlan('starter')).toBe(true)
    expect(
      resolveTenantCurrentPlan({
        tenantSlug: 'demo-zaak',
        subscription: { plan: 'starter', status: 'active', price_monthly: 59 },
        tenant: { plan: 'starter', subscription_status: 'active' },
      }),
    ).toBe('pro')
    expect(subscriptionMonthlyEurosFromPlan('starter', 59)).toBe(99)
  })
})