/** Zelfde slug-ruis als klantscherm (`mariamsmarket` vs `mirams-market`). */
export function normalizeRetailSleighTenantKey(tenantSlug: string): string {
  return tenantSlug.trim().toLowerCase().replace(/[^a-z0-9]/g, '')
}

const RETAIL_SLEIGH_PILOT_TENANT_KEYS = new Set([
  'miramsmarket',
  'mariamsmarket',
  'mirammarket',
  'mariammarket',
])

/** Pilot Mariams/Mirams Market + tenant_settings-vlag (alleen retail). */
export function retailKassaSeasonalSleighEnabledForTenant(
  tenantSlug: string,
  settingsFlag?: boolean | null,
): boolean {
  if (settingsFlag) return true
  return RETAIL_SLEIGH_PILOT_TENANT_KEYS.has(normalizeRetailSleighTenantKey(tenantSlug))
}