import { overzichtOmzetSubmenuVisible } from '@/lib/tenant-modules'

export const ZAAK_ANALYTICS_SUBMENU_ID = 'sm_rpt_zaak_analytics'

/** Zelfde toegang als omzet-/verkooprapporten. */
export function zaakAnalyticsSubmenuVisible(
  enabledJson: Record<string, boolean> | null | undefined,
): boolean {
  if (enabledJson?.sm_rpt_zaak_analytics === false) return false
  if (enabledJson?.sm_rpt_zaak_analytics === true) return true
  return overzichtOmzetSubmenuVisible(enabledJson)
}