/**
 * Tweede scherm (klant): lokaal BroadcastChannel — geen server, geen impact op
 * kassa als klantscherm niet geopend is.
 */

export const KASSA_CUSTOMER_DISPLAY_CHANNEL_PREFIX = 'vysion-klantscherm'

export function kassaCustomerDisplayChannelName(tenantSlug: string, sessionToken: string): string {
  return `${KASSA_CUSTOMER_DISPLAY_CHANNEL_PREFIX}-${tenantSlug}-${sessionToken}`
}

/** Fallback naast BroadcastChannel — andere vensters op dezelfde pc (tweede monitor). */
export function kassaKlantschermLocalPayloadKey(tenantSlug: string, sessionToken: string): string {
  return `vysion_klantscherm_payload_${tenantSlug.trim()}_${sessionToken.trim()}`
}

export function writeKassaKlantschermLocalPayload(
  tenantSlug: string,
  sessionToken: string,
  message: KassaCustomerDisplayMessage,
): void {
  if (typeof window === 'undefined' || !sessionToken.trim()) return
  try {
    localStorage.setItem(
      kassaKlantschermLocalPayloadKey(tenantSlug, sessionToken),
      JSON.stringify({ at: Date.now(), message }),
    )
  } catch {
    /* ignore */
  }
}

export function readKassaKlantschermLocalPayload(
  tenantSlug: string,
  sessionToken: string,
): KassaCustomerDisplayMessage | null {
  if (typeof window === 'undefined' || !sessionToken.trim()) return null
  try {
    const raw = localStorage.getItem(kassaKlantschermLocalPayloadKey(tenantSlug, sessionToken))
    if (!raw) return null
    const parsed = JSON.parse(raw) as { message?: unknown }
    if (!isKassaCustomerDisplayMessage(parsed.message)) return null
    return parsed.message
  } catch {
    return null
  }
}

/** Duur bedankmelding op klantscherm na betaling (daarna weer datum/klok). */
export const KASSA_CUSTOMER_DISPLAY_THANK_YOU_MS = 10_000

export type KassaCustomerDisplayLine = {
  label: string
  qty: number
  lineTotal: number
}

export type KassaCustomerDisplayMessage =
  | {
      v: 1
      phase: 'idle'
      tenantSlug: string
      businessName: string
    }
  | {
      v: 1
      phase: 'cart'
      tenantSlug: string
      businessName: string
      lines: KassaCustomerDisplayLine[]
      totalInclVat: number
      /** Dine-in: vooraf gelokaliseerd (kassa → BroadcastChannel). */
      dineInSubtitle?: string
    }
  | {
      v: 1
      phase: 'checkout'
      tenantSlug: string
      businessName: string
      lines: KassaCustomerDisplayLine[]
      subtotalExVat: number
      vatRate: number
      vatAmount: number
      /** Meerdere btw-tarieven (categorie); dan per regel tonen i.p.v. alleen vatRate. */
      vatLines?: { rate: number; amount: number }[]
      totalInclVat: number
      dineInSubtitle?: string
      /** true = klantscherm toont Bancontact-QR (niet bij contant). */
      showKlantschermQr?: boolean
      /** Bedrag op QR (split: kaartdeel). */
      qrPayAmount?: number
    }
  | {
      v: 1
      phase: 'thankYou'
      tenantSlug: string
      businessName: string
      totalInclVat: number
      dineInSubtitle?: string
    }

export function isKassaCustomerDisplayMessage(x: unknown): x is KassaCustomerDisplayMessage {
  if (!x || typeof x !== 'object') return false
  const o = x as Record<string, unknown>
  if (o.kind != null) return false
  return o.v === 1 && typeof o.phase === 'string' && typeof o.tenantSlug === 'string'
}

/** Klantscherm → kassa: Mollie QR-status (zelfde BroadcastChannel). */
export type KlantschermQrPayStatusMessage = {
  v: 1
  kind: 'klantscherm_qr_pay_status'
  tenantSlug: string
  status: 'paid' | 'failed' | 'canceled'
  providerPaymentId?: string
}

export function isKlantschermQrPayStatusMessage(x: unknown): x is KlantschermQrPayStatusMessage {
  if (!x || typeof x !== 'object') return false
  const o = x as Record<string, unknown>
  return (
    o.v === 1 &&
    o.kind === 'klantscherm_qr_pay_status' &&
    typeof o.tenantSlug === 'string' &&
    (o.status === 'paid' || o.status === 'failed' || o.status === 'canceled')
  )
}
