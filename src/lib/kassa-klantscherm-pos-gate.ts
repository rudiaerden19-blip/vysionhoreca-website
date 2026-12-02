/**
 * Retail POS: aan met winkelkassa, tenzij superadmin submenu Klantscherm expliciet uit.
 * Geen tenant_settings.klantscherm_enabled (default false in DB) — dat is promo's/QR, niet POS-spiegel.
 */
export function retailKlantschermBroadcastEnabled(
  retailKassaModuleOn: boolean,
  enabledModulesJson: Record<string, boolean> | null | undefined,
): boolean {
  if (!retailKassaModuleOn) return false
  if (enabledModulesJson?.sm_inst_klantscherm === false) return false
  return true
}