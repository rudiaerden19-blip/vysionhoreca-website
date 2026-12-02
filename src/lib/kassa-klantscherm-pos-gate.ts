/**
 * Kassa ↔ klantscherm BroadcastChannel: aan als submenu Klantscherm mag,
 * tenzij op de Klantscherm-pagina expliciet uit gezet (klantscherm_enabled === false).
 */
export function kassaKlantschermBroadcastEnabled(
  klantschermSubmenuOn: boolean,
  klantschermEnabledSetting: boolean | null | undefined,
): boolean {
  if (!klantschermSubmenuOn) return false
  if (klantschermEnabledSetting === false) return false
  return true
}