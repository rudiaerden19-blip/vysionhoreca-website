/** Zelfde slug-ruis als klantscherm (`mariamsmarket` vs `mirams-market`). */
export function normalizeKassaSleighTenantKey(tenantSlug: string): string {
  return tenantSlug.trim().toLowerCase().replace(/[^a-z0-9]/g, '')
}

const SLEIGH_PLAYED_STORAGE_KEY = 'kassa_seasonal_sleigh_played:v1:'
/** @deprecated alleen nog lezen voor migratie */
const SLEIGH_PLAYED_SESSION_LEGACY = 'kassa_seasonal_sleigh_played:'
const sleighPlayedThisTab = new Set<string>()

function sleighTenantKey(tenantSlug: string): string {
  return normalizeKassaSleighTenantKey(tenantSlug)
}

function sleighPlayedStorageItemKey(tenantKey: string): string {
  return SLEIGH_PLAYED_STORAGE_KEY + tenantKey
}

/**
 * Kerstslee al getoond op dit toestel/browser-profiel (localStorage).
 * Blijft uit na admin → kassa, nieuw tabblad of browser herstart.
 */
export function kassaSeasonalSleighAlreadyPlayed(tenantSlug: string): boolean {
  const key = sleighTenantKey(tenantSlug)
  if (sleighPlayedThisTab.has(key)) return true
  if (typeof localStorage === 'undefined') return false
  try {
    const storageKey = sleighPlayedStorageItemKey(key)
    if (localStorage.getItem(storageKey) === '1') return true
    if (typeof sessionStorage !== 'undefined') {
      const legacy = sessionStorage.getItem(SLEIGH_PLAYED_SESSION_LEGACY + key)
      if (legacy === '1') {
        localStorage.setItem(storageKey, '1')
        return true
      }
    }
    return false
  } catch {
    return sleighPlayedThisTab.has(key)
  }
}

export function markKassaSeasonalSleighPlayed(tenantSlug: string): void {
  const key = sleighTenantKey(tenantSlug)
  sleighPlayedThisTab.add(key)
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(sleighPlayedStorageItemKey(key), '1')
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