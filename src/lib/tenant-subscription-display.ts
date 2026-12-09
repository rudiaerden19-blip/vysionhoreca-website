import { MONTHLY_PRICE_WITHOUT_HARDWARE, MONTHLY_PRICE_WITH_HARDWARE } from '@/lib/pricing-hardware'

/** Legacy type — alle kassa-tenants worden als pro behandeld. */
export type TenantPlanTier = 'pro'

export function normalizeSubscriptionPlan(_plan: string | null | undefined): TenantPlanTier {
  return 'pro'
}

export function isPremiumPlan(_plan: string | null | undefined): boolean {
  return true
}

export function tenantHasPaidPremiumLicense(
  _invoices: unknown[] | null | undefined,
): boolean {
  return false
}

export function resolveTenantCurrentPlan(_input: {
  tenantSlug: string
  subscription?: { plan?: string | null; status?: string | null; price_monthly?: number | null } | null
  tenant?: { plan?: string | null; subscription_status?: string | null } | null
  licenseInvoices?: unknown[] | null
}): TenantPlanTier {
  return 'pro'
}

export function subscriptionMonthlyEurosFromPlan(
  _plan: string | null | undefined,
  _priceMonthly?: number | null,
): number {
  return MONTHLY_PRICE_WITH_HARDWARE
}

export function tenantPlanMonthlyEuros(
  _plan: TenantPlanTier,
  _subscription: { price_monthly?: number | null; plan?: string | null } | null,
): number {
  return MONTHLY_PRICE_WITH_HARDWARE
}

export { MONTHLY_PRICE_WITHOUT_HARDWARE, MONTHLY_PRICE_WITH_HARDWARE }