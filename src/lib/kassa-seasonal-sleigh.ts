/** Zelfde slug-ruis als klantscherm (`mariamsmarket` vs `mirams-market`). */
export function normalizeKassaSleighTenantKey(tenantSlug: string): string {
  return tenantSlug.trim().toLowerCase().replace(/[^a-z0-9]/g, '')
}

/**
 * Kerstslee op horeca- en retail-kassa. Standaard aan voor alle tenants.
 * Uitzetten: `tenant_settings.retail_kassa_seasonal_sleigh_enabled = false`.
 */
export function kassaSeasonalSleighEnabledForTenant(
  _tenantSlug: string,
  settingsFlag?: boolean | null,
): boolean {
  if (settingsFlag === false) return false
  return true
}

/** @deprecated gebruik `kassaSeasonalSleighEnabledForTenant` */
export const retailKassaSeasonalSleighEnabledForTenant = kassaSeasonalSleighEnabledForTenant

/** @deprecated gebruik `normalizeKassaSleighTenantKey` */
export const normalizeRetailSleighTenantKey = normalizeKassaSleighTenantKey