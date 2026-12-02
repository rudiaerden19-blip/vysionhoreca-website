/**
 * Retail POS: tweede scherm zolang winkelkassa-module aan is,
 * tenzij klantscherm expliciet uit in admin of superadmin submenu uit.
 */
export function retailKlantschermBroadcastEnabled(
  retailKassaModuleOn: boolean,
  enabledModulesJson: Record<string, boolean> | null | undefined,
  klantschermEnabledSetting: boolean | null | undefined,
): boolean {
  if (!retailKassaModuleOn) return false
  if (klantschermEnabledSetting === false) return false
  if (!enabledModulesJson || Object.keys(enabledModulesJson).length === 0) return true
  if (enabledModulesJson.sm_inst_klantscherm === false) return false
  if (enabledModulesJson.sm_inst_klantscherm === true) return true
  return (
    enabledModulesJson['retail-kassa'] === true || enabledModulesJson.sm_retail_kassa_pos === true
  )
}