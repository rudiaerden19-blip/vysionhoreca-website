/**
 * Verkoopprijs-popup op de retail-kassa.
 * Zolang dat venster open is, hoort het toetsenbord bij Naam en Prijs.
 * De barcodescanner mag die toetsen niet opeten.
 */
export function retailPriceFixTypingOwnsKeyboard(priceFixOpen: boolean): boolean {
  return priceFixOpen === true
}

/** Lege startnaam: een kale EAN-placeholder is geen artikelnaam. */
export function initialRetailPriceFixName(skuName: string): string {
  const name = skuName.trim()
  if (!name || /^EAN\s+/i.test(name)) return ''
  return retailProductNameLeadingCapital(name)
}

/** Productnaam in winkel: altijd hoofdletter aan het begin (Coca cola, niet coca cola). */
export function retailProductNameLeadingCapital(name: string): string {
  if (!name) return name
  const first = name.charAt(0).toLocaleUpperCase('nl-BE')
  if (first === name.charAt(0)) return name
  return `${first}${name.slice(1)}`
}
