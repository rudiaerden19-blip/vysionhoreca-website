/** Klantscherm: altijd Nederlands (niet mee met kassa-taal). */
export const KLANTSCHERM_NL = {
  missingToken:
    'Ongeldige link. Open het klantscherm via het menu Winkelkassa (of Kassa) → Klantscherm → «Klantscherm openen».',
  disabledInSettings:
    'Klantscherm staat uit. Ga in het adminmenu naar Winkelkassa → Klantscherm, zet «Gebruik klantscherm» aan en sla op.',
  waitingForKassa: 'Verbonden. Wacht op bestelling aan de kassa…',
  welcomePrefix: 'Welkom bij',
  yourOrder: 'Uw bestelling',
  checkoutTitle: 'Afrekenen',
  totalInclVat: 'Totaal incl. btw',
  emptyCartHint: 'Geen artikelen in de mand',
  paymentSuccessTitle: 'Betaling geslaagd',
  thankYouClosing: 'Bedankt voor uw bestelling',
  qrHint: 'Scan de QR-code met uw bankapp (overschrijving) en bevestig',
  qrScanFallback: 'Scannen lukt niet? Maak een overschrijving handmatig naar het rekeningnummer hieronder.',
  qrShowPhone: 'Toon daarna «betaling geslaagd» op uw gsm aan de medewerker',
  qrPaymentFailed: 'QR-betaling kan niet getoond worden. Betaal aan de kassa.',
  qrIbanMissing: 'Rekeningnummer (IBAN) ontbreekt. De eigenaar vult dit in bij Instellingen → Klantscherm.',
  qrCreateFailed: 'QR is nu niet beschikbaar. Betaal aan de kassa.',
  qrAccountLabel: 'Rekening',
} as const
