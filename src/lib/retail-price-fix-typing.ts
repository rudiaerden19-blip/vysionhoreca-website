/**
 * Verkoopprijs-popup op de retail-kassa.
 * Zolang dat venster open is, hoort het toetsenbord bij Naam en Prijs.
 * De barcodescanner mag die toetsen niet opeten.
 */
export function retailPriceFixTypingOwnsKeyboard(priceFixOpen: boolean): boolean {
  return priceFixOpen === true
}
