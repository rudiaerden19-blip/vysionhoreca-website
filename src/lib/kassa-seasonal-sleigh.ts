/** Zelfde slug-ruis als klantscherm (`mariamsmarket` vs `mirams-market`). */
export function normalizeKassaSleighTenantKey(tenantSlug: string): string {
  return tenantSlug.trim().toLowerCase().replace(/[^a-z0-9]/g, '')
}

const SLEIGH_SESSION_KEY = 'kassa_seasonal_sleigh_played:'
const sleighPlayedThisTab = new Set<string>()

function sleighTenantKey(tenantSlug: string): string {
  return normalizeKassaSleighTenantKey(tenantSlug)
}

/** Kerstslee al getoond in dit browsertabblad (ook na admin → kassa). */
export function kassaSeasonalSleighAlreadyPlayed(tenantSlug: string): boolean {
  const key = sleighTenantKey(tenantSlug)
  if (sleighPlayedThisTab.has(key)) return true
  if (typeof sessionStorage === 'undefined') return false
  try {
    return sessionStorage.getItem(SLEIGH_SESSION_KEY + key) === '1'
  } catch {
    return sleighPlayedThisTab.has(key)
  }
}

export function markKassaSeasonalSleighPlayed(tenantSlug: string): void {
  const key = sleighTenantKey(tenantSlug)
  sleighPlayedThisTab.add(key)
  if (typeof sessionStorage === 'undefined') return
  try {
    sessionStorage.setItem(SLEIGH_SESSION_KEY + key, '1')
  } catch {
    /* private mode */
  }
}

/** Snelmenu open voor eerste kerstslee; daarna dicht tot de gebruiker tikt. */
export function kassaSeasonalSleighShouldOpenQuickMenu(
  tenantSlug: string,
  settingsFlag?: boolean | null,
): boolean {
  return (
    kassaSeasonalSleighEnabledForTenant(tenantSlug, settingsFlag) &&
    !kassaSeasonalSleighAlreadyPlayed(tenantSlug)
  )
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