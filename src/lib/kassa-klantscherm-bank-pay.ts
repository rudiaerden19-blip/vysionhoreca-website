import type { KassaPaymentMethod } from '@/lib/kassa-cart-types'

/** Wacht op bevestiging kassa na SEPA-QR op klantscherm (alle tenants). */
export type KlantschermBankPayPending =
  | { kind: 'single'; method: Extract<KassaPaymentMethod, 'CARD' | 'BANCONTACT'> }
  | { kind: 'split'; cash: number; card: number }