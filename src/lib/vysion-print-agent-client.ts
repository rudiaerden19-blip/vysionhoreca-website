/** Lokale Vysion Print Agent (Windows): http://127.0.0.1:9742 */

import {
  resolveVysionPrintAgentOrigin,
  type ResolveVysionPrintAgentOriginInput,
} from '@/lib/kassa-lan-print'
import { shouldRoutePrintViaCloudQueue } from '@/lib/print-agent-cloud/device-detect'
import {
  cloudEnqueueJobToUserResult,
  postPrintAgentEnqueue,
} from '@/lib/print-agent-cloud/enqueue-client'
import {
  buildDrawerOnlyIdempotencyKey,
  buildPrintJobIdempotencyKey,
} from '@/lib/print-agent-cloud/idempotency'

const DEFAULT_AGENT_ORIGIN = 'http://127.0.0.1:9742'

/** Context voor LAN-print (alleen tenants met kassa_lan_print_enabled). */
export type VysionPrintAgentSendContext = Pick<
  ResolveVysionPrintAgentOriginInput,
  'lanPrintEnabled' | 'tenantSlug' | 'tenantDefaultHost'
> & {
  /** Pilot: iPad → HTTPS cloud-wachtrij (default uit per tenant). */
  cloudPrintEnabled?: boolean
  /** Bewuste herdruk: unieke suffix op idempotency key. */
  cloudPrintReprintNonce?: string
}

function printAgentTargetAddressSpace(origin: string): 'local' | 'private' {
  return /127\.0\.0\.1|localhost/i.test(origin) ? 'local' : 'private'
}

async function resolveOriginArg(
  originOrContext?: string | VysionPrintAgentSendContext,
): Promise<string> {
  if (typeof originOrContext === 'string') return originOrContext
  if (originOrContext && typeof originOrContext === 'object') {
    return resolveVysionPrintAgentOrigin({
      lanPrintEnabled: originOrContext.lanPrintEnabled === true,
      tenantSlug: originOrContext.tenantSlug,
      tenantDefaultHost: originOrContext.tenantDefaultHost,
    })
  }
  return DEFAULT_AGENT_ORIGIN
}

export type VysionPrintAgentItem = {
  quantity: number
  name: string
  price: number
  choices?: { name: string; price: number }[]
  notes?: string
}

export type VysionPrintAgentVatLine = {
  rate: number
  tax: number
}

export type VysionPrintAgentOrderData = {
  orderNumber: number | string
  orderType?: string
  tableNumber?: number | string | null
  items: VysionPrintAgentItem[]
  subtotal: number
  tax: number
  total: number
  paymentMethod?: string
  isOnlineOrder?: boolean
  requestedDateTime?: string
  customerName?: string
  customerPhone?: string
  customerAddress?: string
  customerNotes?: string
  /** Naam/instructie groot onder ordertype (numpad / productoptie). */
  receiptHeadingNames?: string[]
  /** Meerdere BTW-tarieven (categorie-BTW); anders valt agent terug op businessInfo.vatRate. */
  vatLines?: VysionPrintAgentVatLine[]
}

export type VysionPrintAgentBusinessInfo = {
  name?: string
  address?: string
  postalCode?: string
  city?: string
  phone?: string
  vatNumber?: string
  website?: string
  vatRate?: number
}

export type VysionPrintAgentBody = {
  winkelnaam?: string
  storeName?: string
  bonInhoud: string
  receiptText?: string
  orderData?: VysionPrintAgentOrderData
  businessInfo?: VysionPrintAgentBusinessInfo
  copies?: number
  /** Open kassa-lade (drawer-kick) na het printen. */
  openDrawer?: boolean
  /** Retail: ESC p via RAW (geen GDI / geen strook). Horeca laat weg. */
  drawerKickMode?: 'raw' | 'gdi'
  /** Retail: kick vóór eerste bonbyte. */
  drawerKickTiming?: 'before_print'
  /**
   * Retail contant: lade in dezelfde ESC/POS-stream (agent 2.0.19+).
   * `openDrawer` blijft false zodat een oude agent géén GDI /drawer-job start.
   */
  retailIntegratedDrawer?: boolean
  /** POST /drawer: zelfde RAW-pad als retail-bon. */
  retailDrawer?: boolean
  /** "kassa" (default, volledige bon) of "keuken" (compacte keukenbon). */
  receiptMode?: 'kassa' |  'keuken'
  /** Alleen TD80-agent gebruikt dit (review-QR). Epson/Star negeren het veld. */
  reviewUrl?: string
  /** false = geen auto-keukenbon na kassabon (Print Agent companionKitchen). */
  companionKitchen?: boolean
}

/** Zelfde JSON als POST /print — Android-app (PrintBridgeActivity) verwacht identieke structuur. */
function buildAgentRequestPayload(body: VysionPrintAgentBody) {
  return {
    winkelnaam: body.winkelnaam ?? body.storeName,
    storeName: body.storeName ?? body.winkelnaam,
    bonInhoud: body.bonInhoud ?? body.receiptText ?? '',
    receiptText: body.receiptText ?? body.bonInhoud ?? '',
    orderData: body.orderData,
    businessInfo: body.businessInfo,
    copies: body.copies,
    openDrawer: body.openDrawer === true,
    ...(body.retailIntegratedDrawer === true ? { retailIntegratedDrawer: true } : {}),
    receiptMode: body.receiptMode || 'kassa',
    reviewUrl: body.reviewUrl,
    ...(body.companionKitchen === false ? { companionKitchen: false } : {}),
    ...(body.drawerKickMode === 'raw' ? { drawerKickMode: 'raw' as const } : {}),
    ...(body.drawerKickTiming === 'before_print'
      ? { drawerKickTiming: 'before_print' as const }
      : {}),
    ...(body.retailDrawer === true ? { retailDrawer: true } : {}),
  }
}

function isAndroidUserAgent(): boolean {
  if (typeof navigator === 'undefined') return false
  return /Android/i.test(navigator.userAgent)
}

const ANDROID_KIOSK_SESSION_STORAGE_KEY = 'vysion_android_kiosk_session'

function persistAndroidKioskHint(): void {
  try {
    sessionStorage.setItem(ANDROID_KIOSK_SESSION_STORAGE_KEY, '1')
  } catch {
    /* private mode */
  }
  try {
    localStorage.setItem(ANDROID_KIOSK_SESSION_STORAGE_KEY, '1')
  } catch {
    /* private mode / quota */
  }
}

function readStoredAndroidKioskHint(): boolean {
  try {
    return (
      sessionStorage.getItem(ANDROID_KIOSK_SESSION_STORAGE_KEY) === '1' ||
      localStorage.getItem(ANDROID_KIOSK_SESSION_STORAGE_KEY) === '1'
    )
  } catch {
    return false
  }
}

/** Zelfde query als Vysion Kiosk „Open kassa in Chrome” (`MainActivity.ANDROID_KIOSK_Q`). */
function hasAndroidKioskSessionHint(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const q = new URLSearchParams(window.location.search).get('vysion_android_kiosk')
    if (q === '1') {
      persistAndroidKioskHint()
      return true
    }
    return readStoredAndroidKioskHint()
  } catch {
    return false
  }
}

/**
 * Chrome Android „Desktopweergave”: UA kan op Linux-desktop lijken zonder „Android”-token.
 * Touchscreen + Chrome + geen Windows/Mac wijst nog vaak op tablet/kiosk met misleidende UA.
 */
function looksLikeAndroidChromeDesktopUa(): boolean {
  if (typeof navigator === 'undefined') return false
  if (navigator.maxTouchPoints <= 0) return false
  const ua = navigator.userAgent
  if (!/\bChrome\/\d/.test(ua) || /\bEdg\//.test(ua)) return false
  if (/\bWindows NT\b/.test(ua) || /\bMac OS X\b/.test(ua)) return false
  return /\bLinux\b/.test(ua) || /\bAndroid\b/.test(ua)
}

/**
 * Tablet-printstrategie (brug eerst, fetch-timeout race): Android UA, kiosk-flag, of verdachte desktop-UA op touch-Chrome.
 */
export function isAndroidTabletPrintClient(): boolean {
  return isAndroidUserAgent() || hasAndroidKioskSessionHint() || looksLikeAndroidChromeDesktopUa()
}

/** UTF-8 → Base64 zoals Android Base64.DEFAULT (standaard alphabet, geen regelbreuken). */
function utf8ToBase64Json(utf8Json: string): string {
  if (typeof btoa === 'undefined') return ''
  try {
    return btoa(unescape(encodeURIComponent(utf8Json)))
  } catch {
    return ''
  }
}

/**
 * Custom scheme naar Vysion Kiosk-app.
 *
 * **Niet** `location.assign`als eerste keus: dan navigeert het **huidige** tabblad weg van HTTPS-kassa → SPA breekt,
 * gebruiker valt vaak terug op Chrome-start of moet opnieuw inloggen.
 *
 * Eerst `_blank`(popup of `<a target="_blank">`): hoofdtab blijft op de webkassa; het systeem stuurt de intent nog steeds naar de app.
 */
function openKioskDeepLink(url: string): boolean {
  if (typeof window === 'undefined') return false

  try {
    const secondary = window.open(url, '_blank')
    if (secondary != null) {
      window.setTimeout(() => {
        try {
          secondary.close()
        } catch {
          /* blanco tab na externe scheme — niet kritisch */
        }
      }, 500)
      return true
    }
  } catch {
    /* popup geblokkeerd */
  }

  if (typeof document !== 'undefined') {
    try {
      const a = document.createElement('a')
      a.href = url
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      a.style.display = 'none'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      return true
    } catch {
      /* fallback hieronder */
    }
  }

  try {
    window.location.assign(url)
    return true
  } catch {
    return false
  }
}

/**
 * Chrome op Android blokkeert vaak fetch naar http://127.0.0.1. De Vysion Kiosk-app registreert
 * vysionkiosk:// — zelfde payload als de Windows Print Agent (geen wijziging in apps/vysion-print-agent).
 *
 * UI-feedback hoort in React (banner), niet via window.alert ná async — Chrome blokkeert dat vaak.
 */
function tryVysionKioskPrintBridge(body: VysionPrintAgentBody): { ok: boolean; reason?: string } {
  if (typeof document === 'undefined') return { ok: false, reason: 'Geen document (SSR).'}
  if (!isAndroidTabletPrintClient()) {
    return { ok: false, reason: 'Geen tablet/kiosk-sessie — overslaan van vysionkiosk://.'}
  }
  const payload = buildAgentRequestPayload(body)
  let json: string
  try {
    json = JSON.stringify(payload)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    return { ok: false, reason: `JSON.stringify mislukt: ${msg}`}
  }
  const d = utf8ToBase64Json(json)
  if (!d) return { ok: false, reason: 'Base64 mislukt (boninhoud te groot of speciale tekens).'}
  const enc = encodeURIComponent(d)
  if (enc.length > 750_000) {
    return { ok: false, reason: `URL te lang (${enc.length} tekens); bon moet korter of agent via USB PC.`}
  }
  const url = `vysionkiosk://print?d=${enc}`
  /** Korte defer: React kan succes-banner nog pinten voordat secundair tabblad/scheme wordt geopend. */
  if (typeof window !== 'undefined') {
    window.setTimeout(() => {
      openKioskDeepLink(url)
    }, 48)
    return { ok: true }
  }
  return { ok: false, reason: 'Geen window.'}
}

function tryVysionKioskDrawerBridge(): boolean {
  if (typeof document === 'undefined' || !isAndroidTabletPrintClient()) return false
  return openKioskDeepLink('vysionkiosk://drawer')
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export type PrintAgentHealth = {
  ok: boolean
  printerConfigured: boolean
  printerName: string | null
  kitchenPrinterName: string | null
}

/** GET /health — o.a. of keukenprinter in de agent is ingesteld. */
export async function fetchPrintAgentHealth(
  originOrContext: string | VysionPrintAgentSendContext = DEFAULT_AGENT_ORIGIN,
): Promise<PrintAgentHealth> {
  const origin =
    typeof originOrContext === 'string'
      ? originOrContext
      : await resolveOriginArg(originOrContext)
  const base = origin.replace(/\/$/, '')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 3000)
  try {
    const init: RequestInit = {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      signal: controller.signal,
    }
    ;(init as RequestInit & { targetAddressSpace?: string }).targetAddressSpace =
      printAgentTargetAddressSpace(origin)
    const r = await fetch(`${base}/health`, init)
    if (!r.ok) {
      return {
        ok: false,
        printerConfigured: false,
        printerName: null,
        kitchenPrinterName: null,
      }
    }
    const j = (await r.json()) as {
      ok?: boolean
      printerConfigured?: boolean
      printerName?: string | null
      kitchenPrinterName?: string | null
    }
    const p =
      j.printerName != null && String(j.printerName).trim() !== ''
        ? String(j.printerName).trim()
        : null
    const k =
      j.kitchenPrinterName != null && String(j.kitchenPrinterName).trim() !== ''
        ? String(j.kitchenPrinterName).trim()
        : null
    return {
      ok: j.ok === true,
      printerConfigured: j.printerConfigured === true,
      printerName: p,
      kitchenPrinterName: k,
    }
  } catch {
    return { ok: false, printerConfigured: false, printerName: null, kitchenPrinterName: null }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Aparte keukenprinter in agent (veld ingevuld én niet dezelfde als zaak/kassa).
 * Bij true stuurt de kassa receiptMode `keuken`→ agent print op die printer.
 */
export function printAgentHasDedicatedKitchenPrinter(health: PrintAgentHealth): boolean {
  const kitchen = health.kitchenPrinterName?.trim()
  if (!kitchen) return false
  const primary = health.printerName?.trim()
  if (!primary) return false
  return kitchen.localeCompare(primary, undefined, { sensitivity: 'accent'}) !== 0
}

export type VysionPrintAgentClientOpts = {
  /** Standaard 3. Retail: 1 voorkomt een tweede bon bij timeout terwijl de printer nog bezig is. */
  postAttempts?: number
  /** Standaard 6000 ms. Retail mag trager zijn (USB + rijke bon). */
  postTimeoutMs?: number
}

async function postPrintOnce(
  body: VysionPrintAgentBody,
  origin: string,
  postTimeoutMs = 6000,
): Promise<{ ok: boolean; detail: string }> {
  /** Hard timeout zodat een hangende agent de UI niet 30s vastzet. */
  const controller = new AbortController()
  const hardDeadlineMs = Math.max(postTimeoutMs + 1000, postTimeoutMs)
  const timer = setTimeout(() => controller.abort(), postTimeoutMs)
  const url = `${origin.replace(/\/$/, '')}/print`
  try {
    const init: RequestInit = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json'},
      body: JSON.stringify(buildAgentRequestPayload(body)),
      mode: 'cors',
      credentials: 'omit',
      signal: controller.signal,
    }
    ;(init as RequestInit & { targetAddressSpace?: string }).targetAddressSpace =
      printAgentTargetAddressSpace(origin)

    const r = await Promise.race([
      fetch(url, init),
      sleep(hardDeadlineMs).then(() => {
        controller.abort()
        throw new DOMException('Hard deadline bij POST /print', 'AbortError')
      }),
    ])
    const text = await Promise.race([
      r.text(),
      sleep(Math.min(8000, Math.max(3000, Math.floor(postTimeoutMs / 2)))).then(() => {
        throw new DOMException('Hard deadline bij lezen antwoord print-service', 'AbortError')
      }),
    ])
    let data: { success?: boolean; error?: string } | null = null
    try {
      data = text ? (JSON.parse(text) as { success?: boolean; error?: string }) : null
    } catch {
      data = null
    }
    if (r.ok && data?.success === true) return { ok: true, detail: ''}
    const agentErr = data?.error != null ? String(data.error) : ''
    const snippet = (text || '').slice(0, 280).trim() || '(lege response)'
    return {
      ok: false,
      detail: `POST ${url} → HTTP ${r.status} ${r.statusText}${agentErr ? `. Agent: ${agentErr}`: ''}. Body: ${snippet}`,
    }
  } catch (e) {
    const name = e instanceof Error ? e.name : 'Error'
    const msg = e instanceof Error ? e.message : String(e)
    if (name === 'AbortError') {
      return {
        ok: false,
        detail: `Timeout 6s naar ${url}. Start de Print Agent (Windows) of Vysion printdienst (tablet), of controleer firewall.`,
      }
    }
    return {
      ok: false,
      detail: `${name}: ${msg} (geen verbinding met ${url} — agent uit of geblokkeerd).`,
    }
  } finally {
    clearTimeout(timer)
  }
}

/** Resultaat voor UI (alert) bij mislukte bon. */
export type VysionPrintAgentResult =
  | { ok: true; delivery?: 'local' | 'cloud_queued'; jobId?: string }
  | { ok: false; error: string }

async function sendViaCloudPrintQueue(
  body: VysionPrintAgentBody,
  context: VysionPrintAgentSendContext,
): Promise<VysionPrintAgentResult> {
  const tenantSlug = context.tenantSlug?.trim()
  if (!tenantSlug) {
    return { ok: false, error: 'Cloud print: tenant ontbreekt in printcontext.' }
  }
  const idempotencyKey = buildPrintJobIdempotencyKey(body, {
    tenantSlug,
    reprintNonce: context.cloudPrintReprintNonce,
  })
  const payload = buildAgentRequestPayload(body)
  const enq = await postPrintAgentEnqueue({
    tenantSlug,
    idempotencyKey,
    payload,
    source: 'kassa-ipad',
  })
  if (!enq.ok) return { ok: false, error: enq.error }
  return cloudEnqueueJobToUserResult(enq.response.job)
}

async function sendToVysionPrintAgentCore(
  body: VysionPrintAgentBody,
  origin: string,
  context?: VysionPrintAgentSendContext,
  clientOpts?: VysionPrintAgentClientOpts,
): Promise<VysionPrintAgentResult> {
  const postAttempts = clientOpts?.postAttempts ?? 3
  const postTimeoutMs = clientOpts?.postTimeoutMs ?? 6000
  if (context && shouldRoutePrintViaCloudQueue(context)) {
    return sendViaCloudPrintQueue(body, context)
  }

  const base = origin.replace(/\/$/, '')
  const tablet = isAndroidTabletPrintClient()

  /**
   * Android / Chrome: fetch naar 127.0.0.1 kan lang vasthangen → gebruikers zien alleen de grijs/blauwe balk.
   * Tablet-route eerst: dezelfde JSON als POST /print via vysionkiosk:// (Vysion Kiosk-app).
   * Windows blijft uitsluitend localhost naar de Print Agent — géén brug eerst.
   */
  if (tablet) {
    const bridge = tryVysionKioskPrintBridge(body)
    if (bridge.ok) return { ok: true, delivery: 'local' }
    const r = await postPrintOnce(body, base, postTimeoutMs)
    if (r.ok) return { ok: true, delivery: 'local' }
    return {
      ok: false,
      error: [
        `Bonafdruk op deze tablet mislukt.`,
        ``,
        `App-brug vysionkiosk://: ${bridge.reason ?? '—'}`,
        ``,
        `Print-service op dit apparaat (127.0.0.1): ${r.detail}`,
        ``,
        `Tip: open de kassa via „Open kassa in Chrome” in de Vysion Kiosk-app en controleer de USB-printer.`,
      ].join('\n'),
    }
  }

  let lastDetail = 'Geen poging uitgevoerd.'
  /** Minder pogingen maar korter tussen herkoppeling — agent meestal wél bereikbaar; 5× lange backoff voelde als „traag“. */
  for (let i = 0; i < postAttempts; i++) {
    const r = await postPrintOnce(body, base, postTimeoutMs)
    if (r.ok) return { ok: true, delivery: 'local' }
    lastDetail = r.detail
    if (i < postAttempts - 1) await sleep(200)
  }

  const parts = [
    `Lokaal printen naar 127.0.0.1:9742 is mislukt.`,
    ``,
    `Laatste fout:`,
    lastDetail,
    ``,
    `Op deze PC: controleer Print Agent bij de klok (groene status) en testprint.`,
  ]
  return { ok: false, error: parts.join('\n') }
}

export async function sendToVysionPrintAgent(
  body: VysionPrintAgentBody,
  originOrContext: string | VysionPrintAgentSendContext = DEFAULT_AGENT_ORIGIN,
  clientOpts?: VysionPrintAgentClientOpts,
): Promise<VysionPrintAgentResult> {
  const context =
    originOrContext && typeof originOrContext === 'object' ? originOrContext : undefined

  /** iPad + cloud: geen localhost/LAN-probe — voorkomt dubbele netwerkactie en LAN-print. */
  if (context && shouldRoutePrintViaCloudQueue(context)) {
    const ms = 25_000
    const core = sendViaCloudPrintQueue(body, context)
    const wallClock = sleep(ms).then(
      (): VysionPrintAgentResult => ({
        ok: false,
        error: `Cloud print reageerde niet binnen ${Math.round(ms / 1000)} seconden. Bon is mogelijk niet in de wachtrij geplaatst.`,
      }),
    )
    return await Promise.race([core, wallClock])
  }

  const origin = await resolveOriginArg(originOrContext)
  const core = sendToVysionPrintAgentCore(body, origin, context, clientOpts)
  /**
   * Altijd een muurklok: sommige Chrome/Android-combinaties laten fetch naar 127.0.0.1 of body.text()
   * vastlopen zonder nette Abort → blauwe „printer wordt aangesproken” voor altijd.
   * Tablet korter (brug hoort direct OK); Windows mag iets langer (meerdere retries).
   */
  const ms = isAndroidTabletPrintClient() ? 18_000 : 55_000
  const wallClock = sleep(ms).then(
    (): VysionPrintAgentResult => ({
      ok: false,
      error:
        `Print-service reageerde niet binnen ${Math.round(ms / 1000)} seconden.\n\n`+
        (isAndroidTabletPrintClient()
          ? 'Tablet: controleer „Vysion printdienst“, USB-printer, open de kassa via „Open kassa in Chrome” in de app, en zet Chrome Desktopweergave UIT. Herstart de Kiosk-app bij twijfel.'
          : 'PC: start de Print Agent (icoon bij de klok), testprint vanuit de agent. Controleer firewall en dat poort 9742 lokaal bereikbaar is.'),
    }),
  )
  return await Promise.race([core, wallClock])
}

/**
 * Stuurt enkel een drawer-kick (kassa-lade open) naar de Print Agent.
 * Gebruikt door de "Lade open"-knop in de kassa-UI.
 */
export async function openCashDrawer(
  originOrContext: string | VysionPrintAgentSendContext = DEFAULT_AGENT_ORIGIN,
  opts?: { timeoutMs?: number; /** Winkelkassa: RAW-lade zonder bon-strook */ retailDrawer?: boolean },
): Promise<boolean> {
  const timeoutMs = opts?.timeoutMs ?? 4000
  const context =
    originOrContext && typeof originOrContext === 'object' ? originOrContext : undefined
  if (context && shouldRoutePrintViaCloudQueue(context)) {
    const tenantSlug = context.tenantSlug?.trim()
    if (!tenantSlug) return false
    const nonce =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : String(Date.now())
    const enq = await postPrintAgentEnqueue({
      tenantSlug,
      idempotencyKey: buildDrawerOnlyIdempotencyKey(tenantSlug, nonce),
      payload: buildAgentRequestPayload({
        bonInhoud: '',
        openDrawer: true,
        receiptMode: 'kassa',
        copies: 1,
      }),
      source: 'kassa-ipad-drawer',
    })
    return enq.ok && enq.response.job.status !== 'failed'
  }

  const origin = await resolveOriginArg(originOrContext)
  const base = origin.replace(/\/$/, '')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const init: RequestInit = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json'},
      body: JSON.stringify(
        opts?.retailDrawer === true
          ? { retailDrawer: true, drawerKickMode: 'raw' }
          : {},
      ),
      mode: 'cors',
      credentials: 'omit',
      signal: controller.signal,
    }
    ;(init as RequestInit & { targetAddressSpace?: string }).targetAddressSpace =
      printAgentTargetAddressSpace(origin)
    const r = await fetch(`${base}/drawer`, init)
    const data = (await r.json().catch(() => null)) as { success?: boolean } | null
    if (r.ok && data?.success === true) return true
    if (tryVysionKioskDrawerBridge()) return true
    return false
  } catch {
    if (tryVysionKioskDrawerBridge()) return true
    return false
  } finally {
    clearTimeout(timer)
  }
}
