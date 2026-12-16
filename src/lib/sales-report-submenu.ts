/** Nieuw rapport — los van bestaande sm_rpt_* helpers in tenant-modules. */

export const SALES_REPORT_SUBMENU_ID = 'sm_rpt_verkoop'

export function salesReportSubmenuVisible(
  enabledJson: Record<string, boolean> | null | undefined,
): boolean {
  if (enabledJson?.sm_rpt_verkoop === false) return false
  if (enabledJson?.sm_rpt_verkoop === true) return true
  if (!enabledJson) return true
  return (
    enabledJson.rapporten === true ||
    enabledJson.sm_rpt_overzicht === true ||
    enabledJson.sm_rpt_z === true ||
    enabledJson.sm_rpt_kasboek === true
  )
}