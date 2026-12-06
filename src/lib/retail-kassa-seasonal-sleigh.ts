/** Pilot + tenant_settings-vlag (geen horeca). */
export function retailKassaSeasonalSleighEnabledForTenant(
  tenantSlug: string,
  settingsFlag?: boolean | null,
): boolean {
  if (settingsFlag) return true
  const s = tenantSlug.trim().toLowerCase()
  return s === 'mirams-market' || s === 'mirams'
}