import { isAdminTenant } from '@/lib/protected-tenants'

/** Keys align with kassa hamburger `modules[].key`. */
export const TENANT_MODULE_IDS = [
  'kassa',
  'retail-kassa',
  'voorraad',
  'online-bestellingen',
  'instellingen',
  'online',
  'reservaties',
  'personeel',
  'rapporten',
  'website',
  'account',
] as const

export type TenantModuleId = (typeof TENANT_MODULE_IDS)[number]

export const TENANT_MODULE_LABELS: Record<TenantModuleId, string> = {
  kassa: 'Kassa (producten, categorieën, …)',
  'retail-kassa': 'Winkelkassa (blokken + barcode)',
  voorraad: 'Voorraad & artikelen',
  'online-bestellingen': 'Online bestellingen (schermen, bestellijst)',
  instellingen: 'Instellingen (uren, levering, betaling)',
  online: 'Online platform (klanten, promoties, WhatsApp, …)',
  reservaties: 'Reservaties',
  personeel: 'Personeel & uren',
  rapporten: 'Rapporten, Z-rapport, analyse',
  website: 'Website & content (design, SEO, media, …)',
  account: 'Mijn account / abonnement',
}

/** Starter template for new tenants (trial still sees all — see resolve). */
export function getStarterEnabledModulesRecord(): Record<TenantModuleId, boolean> {
  return {
    kassa: true,
    'retail-kassa': false,
    voorraad: false,
    'online-bestellingen': true,
    instellingen: true,
    online: true,
    website: true,
    account: true,
    reservaties: false,
    personeel: false,
    rapporten: false,
  }
}

export function allTenantModulesTrue(): Record<TenantModuleId, boolean> {
  return Object.fromEntries(TENANT_MODULE_IDS.map((id) => [id, true])) as Record<
    TenantModuleId,
    boolean
  >
}

function normalizeSubscriptionStatus(s: string | null | undefined): string {
  return (s || '').toLowerCase()
}

export function isTrialSubscriptionActive(
  subscription: { status?: string | null; trial_ends_at?: string | null } | null,
  tenantRow: { subscription_status?: string | null; trial_ends_at?: string | null } | null
): boolean {
  const status = normalizeSubscriptionStatus(
    subscription?.status ?? tenantRow?.subscription_status ?? ''
  )
  if (status !== 'trial') return false
  const ends = subscription?.trial_ends_at || tenantRow?.trial_ends_at
  if (!ends) return true
  return new Date(ends) > new Date()
}

export function isTenantProPlan(
  subscription: { plan?: string | null } | null,
  tenantRow: { plan?: string | null } | null
): boolean {
  const p = (subscription?.plan || tenantRow?.plan || 'starter').toLowerCase()
  return p === 'pro'
}

export function parseEnabledModulesJson(raw: unknown): Record<string, boolean> | null {
  if (raw == null) return null
  if (typeof raw !== 'object' || Array.isArray(raw)) return null
  const out: Record<string, boolean> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'boolean') out[k] = v
  }
  return Object.keys(out).length ? out : null
}

/** Niet-leeg opgeslagen JSON in `tenants.enabled_modules`(superadmin of klant na trial). */
export function hasExplicitEnabledModules(json: Record<string, boolean> | null): boolean {
  return json != null && Object.keys(json).length > 0
}

/**
 * TableVysion / reserverings-registratie: geen kassa-POS, geen online-bestellingen.
 * Gebruikt voor menu (geen dashboard-overzicht) en route-guards.
 */
export function isReservationsSoftwareTenant(
  moduleAccess: Record<TenantModuleId, boolean>,
  enabledModulesJson: Record<string, boolean> | null,
): boolean {
  if (enabledModulesJson && hasExplicitEnabledModules(enabledModulesJson)) {
    return (
      enabledModulesJson.reservaties === true &&
      enabledModulesJson.kassa === false &&
      enabledModulesJson['retail-kassa'] === false &&
      enabledModulesJson['online-bestellingen'] === false
    )
  }
  return (
    !!moduleAccess.reservaties &&
    !moduleAccess.kassa &&
    !moduleAccess['retail-kassa'] &&
    !moduleAccess['online-bestellingen']
  )
}

/**
 * Trial/Pro-basis = alles aan; superadmin (of bewaarde keuze) kan modules uitzetten via expliciete false.
 */
export function mergeFullAccessWithExplicitJson(
  json: Record<string, boolean>
): Record<TenantModuleId, boolean> {
  const out = allTenantModulesTrue()
  for (const id of TENANT_MODULE_IDS) {
    if (json[id] === false) out[id] = false
    if (json[id] === true) out[id] = true
  }
  return out
}

/** Na trial vóór modulekeuze: beperkt starter-pakket. */
export function getResolvedStarterOnlyAccess(): Record<TenantModuleId, boolean> {
  const s = getStarterEnabledModulesRecord()
  return { ...s, kassa: true, account: true, instellingen: true }
}

/**
 * Voor superadmin: DB-json. Zonder JSON en `postTrialModulesConfirmed === false`→ starter (niet alles aan).
 */
export function mergeEnabledModulesFromDb(
  raw: unknown,
  postTrialModulesConfirmed: boolean | null | undefined = true
): Record<TenantModuleId, boolean> {
  const p = parseEnabledModulesJson(raw)
  const starter = getStarterEnabledModulesRecord()
  if (!p) {
    if (postTrialModulesConfirmed === false) {
      return getResolvedStarterOnlyAccess()
    }
    return allTenantModulesTrue()
  }
  const out = {} as Record<TenantModuleId, boolean>
  for (const id of TENANT_MODULE_IDS) {
    if (p[id] === true) out[id] = true
    else if (p[id] === false) out[id] = false
    else out[id] = starter[id]
  }
  return out
}

/**
 * Effective module access for UI and guards.
 * - Platform admin tenants: always all on.
 * - Active trial: standaard alles aan; mét expliciete `enabled_modules`(superadmin) worden alle keys
 *   (inclusief kassa / instellingen / account) exact gevolgd.
 * - Pro plan: idem.
 * - Anders: expliciete JSON indien gezet (geen geforceerde “altijd aan”-modules); anders bij
 *   post_trial_modules_confirmed → legacy vol pakket; bij false → starter-pakket tot klant bevestigt.
 */
export function resolveTenantModules(opts: {
  tenantSlug: string
  enabledModulesJson: Record<string, boolean> | null
  subscription: { status?: string | null; trial_ends_at?: string | null; plan?: string | null } | null
  tenantRow: {
    subscription_status?: string | null
    trial_ends_at?: string | null
    plan?: string | null
    post_trial_modules_confirmed?: boolean | null
  } | null
}): Record<TenantModuleId, boolean> {
  const { tenantSlug, enabledModulesJson, subscription, tenantRow } = opts

  if (isAdminTenant(tenantSlug)) {
    return allTenantModulesTrue()
  }

  const postTrialOk = tenantRow?.post_trial_modules_confirmed !== false
  if (enabledModulesJson && hasExplicitEnabledModules(enabledModulesJson)) {
    return mergeEnabledModulesFromDb(enabledModulesJson, postTrialOk)
  }

  if (isTrialSubscriptionActive(subscription, tenantRow)) {
    return allTenantModulesTrue()
  }
  if (isTenantProPlan(subscription, tenantRow)) {
    return allTenantModulesTrue()
  }

  const hasExplicit =
    enabledModulesJson !== null &&
    enabledModulesJson !== undefined &&
    Object.keys(enabledModulesJson).length > 0

  if (hasExplicit) {
    const starter = getStarterEnabledModulesRecord()
    const out = {} as Record<TenantModuleId, boolean>
    for (const id of TENANT_MODULE_IDS) {
      if (enabledModulesJson![id] === true) out[id] = true
      else if (enabledModulesJson![id] === false) out[id] = false
      else out[id] = starter[id]
    }
    return out
  }

  const postOk = tenantRow?.post_trial_modules_confirmed !== false
  if (postOk) {
    return allTenantModulesTrue()
  }

  return getResolvedStarterOnlyAccess()
}

export function customerNeedsPostTrialModulePicker(
  tenantSlug: string,
  subscription: { status?: string | null; trial_ends_at?: string | null; plan?: string | null } | null,
  tenantRow: {
    subscription_status?: string | null
    trial_ends_at?: string | null
    plan?: string | null
    post_trial_modules_confirmed?: boolean | null
  } | null
): boolean {
  if (!tenantRow) return false
  if (isAdminTenant(tenantSlug)) return false
  if (isTrialSubscriptionActive(subscription, tenantRow)) return false
  if (isTenantProPlan(subscription, tenantRow)) return false
  return tenantRow.post_trial_modules_confirmed === false
}

export type AdminModuleGateResult =
  | { kind: 'always'}
  | { kind: 'module'; module: TenantModuleId }

/** Submenu-id's voor het echte kassascherm (niet pincode-instellingen). */
export const KASSA_POS_SUBMENU_IDS = [
  'sm_kassa_categorieen',
  'sm_kassa_producten',
  'sm_kassa_opties',
  'sm_kassa_allergenen',
  'sm_kassa_labels',
] as const

/** Zelfde “effectief aan”-logica als submenu’s in de hamburger (zonder circulaire imports). */
export function isTenantSubmenuEffectiveOn(
  subId: string,
  enabledJson: Record<string, boolean> | null,
  parentModuleOn: boolean
): boolean {
  if (!enabledJson || !hasExplicitEnabledModules(enabledJson)) {
    return parentModuleOn
  }
  if (enabledJson[subId] === true) return true
  /** Nieuwe retail-intake: bestaande tenants hebben deze key nog niet — volg Artikelen / winkelkassa. */
  if (subId === 'sm_retail_product_intake') {
    if (enabledJson.sm_retail_kassa_producten === true) return true
    if (enabledJson['retail-kassa'] === true) return true
  }
  if (
    subId === 'sm_retail_aankoop' ||
    subId === 'sm_retail_barcodes' ||
    subId === 'sm_retail_stock_log' ||
    subId === 'sm_retail_suppliers' ||
    subId === 'sm_retail_purchase_orders'
  ) {
    if (enabledJson[subId] === false) return false
    if (enabledJson['retail-kassa'] === true || enabledJson.sm_retail_kassa_pos === true) return true
  }
  if (retailBackofficeSubmenuVisible(subId, enabledJson)) return true
  /** Op rekening: alleen expliciet aan via admin-slider (geen default voor alle kassa-zaken). */
  if (subId === 'sm_kassa_op_rekening') {
    if (!enabledJson || !hasExplicitEnabledModules(enabledJson)) return false
    return enabledJson.sm_kassa_op_rekening === true
  }
  /** Vysion Music — aan op kassa-POS tenzij expliciet uit. */
  if (subId === 'sm_kassa_muziek') {
    if (!enabledJson || !hasExplicitEnabledModules(enabledJson)) return parentModuleOn
    if (enabledJson.sm_kassa_muziek === false) return false
    return parentModuleOn
  }
  if (subId === 'sm_rpt_kasboek') return kasboekSubmenuVisible(enabledJson)
  if (subId === 'sm_inst_boekhouding') return boekhoudingSubmenuVisible(enabledJson)
  /** Klantscherm-instellingen: standaard aan met module Instellingen. */
  if (subId === 'sm_inst_klantscherm') return klantschermInstellingenSubmenuVisible(enabledJson)
  return false
}

/**
 * Digitaal kasboek volgt Rapporten. Ontbrekende key bij bestaande zaken = aan
 * zodra rapporten of het Z-rapport aan staat. Expliciet uit blijft uit.
 */
export function klantschermInstellingenSubmenuVisible(
  enabledJson: Record<string, boolean> | null | undefined,
): boolean {
  if (!enabledJson) return false
  if (enabledJson.sm_inst_klantscherm === true) return true
  if (enabledJson.sm_inst_klantscherm === false) {
    /** Retail-preset had dit submenu vaak impliciet uit; wél tonen zolang Instellingen + winkelkassa aan. */
    if (
      enabledJson.instellingen === true &&
      (enabledJson['retail-kassa'] === true || enabledJson.sm_retail_kassa_pos === true)
    ) {
      return true
    }
    return false
  }
  if (enabledJson.instellingen === true) return true
  if (enabledJson.kassa === true) return true
  if (enabledJson['retail-kassa'] === true || enabledJson.sm_retail_kassa_pos === true) return true
  return false
}

export function boekhoudingSubmenuVisible(
  enabledJson: Record<string, boolean> | null | undefined,
): boolean {
  if (!enabledJson) return false
  if (enabledJson.sm_inst_boekhouding === false) return false
  if (enabledJson.sm_inst_boekhouding === true) return true
  return enabledJson.instellingen === true || enabledJson.sm_inst_betaling === true
}

const RETAIL_BACKOFFICE_SUBMENUS = [
  'sm_retail_aankoop',
  'sm_retail_barcodes',
  'sm_retail_stock_log',
  'sm_retail_suppliers',
  'sm_retail_purchase_orders',
] as const

/** Nieuwe winkelmenu's volgen de winkelkassa zolang ze niet expliciet uit staan. */
export function retailBackofficeSubmenuVisible(
  subId: string,
  enabledJson: Record<string, boolean> | null | undefined,
): boolean {
  if (!RETAIL_BACKOFFICE_SUBMENUS.includes(subId as (typeof RETAIL_BACKOFFICE_SUBMENUS)[number])) return false
  if (!enabledJson) return false
  if (enabledJson[subId] === false) return false
  if (enabledJson[subId] === true) return true
  return enabledJson['retail-kassa'] === true || enabledJson.sm_retail_kassa_pos === true
}

export function kasboekSubmenuVisible(
  enabledJson: Record<string, boolean> | null | undefined,
): boolean {
  if (!enabledJson) return false
  if (enabledJson.sm_rpt_kasboek === false) return false
  if (enabledJson.sm_rpt_kasboek === true) return true
  return (
    enabledJson.rapporten === true ||
    enabledJson.sm_rpt_rapporten === true ||
    enabledJson.sm_rpt_z === true
  )
}

/** Schuif `kassa`in Modules (zelfde vlak als pincode/producten …). */
export function isHorecaKassaPosScreenEnabled(
  moduleAccess: Record<TenantModuleId, boolean>
): boolean {
  return !!moduleAccess.kassa
}

/** Schuif `retail-kassa`of submenu «Verkoop (barcode)» — elk apart. */
export function isRetailKassaPosScreenEnabled(
  moduleAccess: Record<TenantModuleId, boolean>,
  enabledJson: Record<string, boolean> | null
): boolean {
  if (enabledJson && hasExplicitEnabledModules(enabledJson)) {
    return (
      enabledJson['retail-kassa'] === true || enabledJson.sm_retail_kassa_pos === true
    )
  }
  if (moduleAccess['retail-kassa']) return true
  return isTenantSubmenuEffectiveOn('sm_retail_kassa_pos', enabledJson, false)
}

/** @deprecated Gebruik isHorecaKassaPosScreenEnabled — subs bepalen POS niet meer. */
export function isKassaPosScreenEnabled(
  _enabledJson: Record<string, boolean> | null,
  parentKassaOn: boolean
): boolean {
  return parentKassaOn
}

/**
 * Op tenant-subdomein (voorbeeld frituurnolim.ordervysion.com) toont de browser-URL `/admin/...`;
 * intern is de route `/shop/:tenant/admin/...`. Alle admin-guards gebruiken deze normalisatie.
 */
export function normalizeShopAdminPathname(pathname: string, tenantSlug: string): string {
  const base = `/shop/${tenantSlug}/admin`
  if (pathname.startsWith(base)) return pathname
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    const suffix = pathname === '/admin'? '' : pathname.slice('/admin'.length)
    return `${base}${suffix}`
  }
  return pathname
}

/** Verkoopscherm `/shop/:slug/admin/kassa`— geen onderdeel van hamburger-submenu-toggles (die gelden voor beheerlijst onder /pincode/producten …). */
export function isShopAdminKassaPosPath(pathnameNormalized: string, tenantSlug: string): boolean {
  const base = `/shop/${tenantSlug}/admin/kassa`
  const p = pathnameNormalized.split('?')[0].replace(/\/+$/, '')
  return p === base
}

/** Winkelkassa `/shop/:slug/admin/retail-kassa`— zelfde vrije toegang als horeca-POS (geen submenu-redirect). */
export function isShopAdminRetailKassaPosPath(pathnameNormalized: string, tenantSlug: string): boolean {
  const base = `/shop/${tenantSlug}/admin/retail-kassa`
  const p = pathnameNormalized.split('?')[0].replace(/\/+$/, '')
  return p === base
}

export function isShopAdminAnyPosPath(pathnameNormalized: string, tenantSlug: string): boolean {
  return (
    isShopAdminKassaPosPath(pathnameNormalized, tenantSlug) ||
    isShopAdminRetailKassaPosPath(pathnameNormalized, tenantSlug) ||
    isShopAdminVysionMusicPath(pathnameNormalized, tenantSlug)
  )
}

/** Vysion Music — fullscreen player (zelfde chrome-gedrag als kassa-POS). */
export function isShopAdminVysionMusicPath(pathnameNormalized: string, tenantSlug: string): boolean {
  const base = `/shop/${tenantSlug}/admin/music`
  const p = pathnameNormalized.split('?')[0].replace(/\/+$/, '')
  return p === base
}

/**
 * Bestemming voor de admin-topbalk «terug naar kassa» — het verkoopscherm.
 * Submenu’s (categorieën, producten, …) gelden voor de hamburger-setup, niet voor toegang tot `/kassa`.
 */
export function getAdminKassaEntryHref(
  tenantSlug: string,
  access: Record<TenantModuleId, boolean>,
  enabledModulesJson: Record<string, boolean> | null
): string | null {
  if (isHorecaKassaPosScreenEnabled(access)) return `/shop/${tenantSlug}/admin/kassa`
  if (isRetailKassaPosScreenEnabled(access, enabledModulesJson)) {
    return `/shop/${tenantSlug}/admin/retail-kassa`
  }
  return null
}

/**
 * Eerste admin-route waar de tenant recht op heeft (bij geweigerde module / kassa uit).
 */
export function getFirstAccessibleAdminPath(
  tenantSlug: string,
  access: Record<TenantModuleId, boolean>,
  enabledModulesJson: Record<string, boolean> | null = null
): string {
  const base = `/shop/${tenantSlug}/admin`

  const posHref = getAdminKassaEntryHref(tenantSlug, access, enabledModulesJson)
  if (posHref) return posHref

  const candidates: { m: TenantModuleId; path: string }[] = [
    { m: 'voorraad', path: '/voorraad'},
    { m: 'online-bestellingen', path: '/bestellingen'},
    { m: 'reservaties', path: '/reserveringen'},
    { m: 'instellingen', path: '/betaling'},
    { m: 'online', path: '/online-status'},
    { m: 'personeel', path: '/personeel'},
    { m: 'rapporten', path: '/rapporten'},
    { m: 'website', path: '/design'},
    { m: 'account', path: '/abonnement'},
  ]
  for (const { m, path } of candidates) {
    if (access[m]) return `${base}${path}`
  }
  return `${base}/`
}

/**
 * Route-toegang: primaire module (adminPathToModule) óf legacy module voor items die
 * onder Website staan maar historisch bij instellingen/online hoorden.
 */
export function hasModuleAccessForPathname(
  pathname: string,
  tenantSlug: string,
  moduleAccess: Record<TenantModuleId, boolean>
): boolean {
  const gate = adminPathToModule(pathname, tenantSlug)
  if (gate.kind !== 'module') return true
  if (moduleAccess[gate.module]) return true
  const base = `/shop/${tenantSlug}/admin`
  let rest = pathname.slice(base.length).split('?')[0]
  rest = rest.replace(/\/$/, '') || '/'
  if (
    (rest.startsWith('/openingstijden') || rest.startsWith('/levering')) &&
    moduleAccess.instellingen
  ) {
    return true
  }
  if (rest.startsWith('/cadeaubonnen') && moduleAccess.online) {
    return true
  }
  if (
    rest.startsWith('/producten') &&
    (moduleAccess['retail-kassa'] || moduleAccess.voorraad)
  ) {
    return true
  }
  if (
    (rest.startsWith('/pincode') ||
      rest.startsWith('/categorieen') ||
      rest.startsWith('/producten') ||
      rest.startsWith('/opties') ||
      rest.startsWith('/allergenen')) &&
    (moduleAccess['online-bestellingen'] || moduleAccess.online) &&
    !isHorecaKassaPosScreenEnabled(moduleAccess) &&
    !isRetailKassaPosScreenEnabled(moduleAccess, null)
  ) {
    return true
  }
  return false
}

/** Parent „aan” voor isSubmenuEnabledInTenantConfig bij verplaatste submenu’s. */
export function submenuParentAllowedForSubmenuId(
  subId: string,
  gate: AdminModuleGateResult,
  moduleAccess: Record<TenantModuleId, boolean>
): boolean {
  if (gate.kind !== 'module') return true
  if (subId === 'sm_inst_opening' || subId === 'sm_inst_levering') {
    return moduleAccess.website || moduleAccess.instellingen
  }
  if (subId === 'sm_online_cadeaubonnen') {
    return moduleAccess.website || moduleAccess.online
  }
  if (subId === 'sm_retail_kassa_producten' || subId === 'sm_voorraad_producten' || subId === 'sm_retail_product_intake') {
    return (
      moduleAccess.kassa || moduleAccess['retail-kassa'] || moduleAccess.voorraad
    )
  }
  if (subId === 'sm_retail_loyalty' || retailBackofficeSubmenuVisible(subId, { 'retail-kassa': true })) {
    return moduleAccess['retail-kassa']
  }
  if (
    subId === 'sm_kassa_pincode' ||
    subId === 'sm_kassa_categorieen' ||
    subId === 'sm_kassa_producten' ||
    subId === 'sm_kassa_opties' ||
    subId === 'sm_kassa_allergenen'
  ) {
    if (moduleAccess.kassa) return true
    return !!(moduleAccess['online-bestellingen'] || moduleAccess.online)
  }
  return moduleAccess[gate.module]
}

/**
 * Map admin pathname to module. Paths under /shop/:tenant/admin only.
 */
export function adminPathToModule(pathname: string, tenantSlug: string): AdminModuleGateResult {
  const base = `/shop/${tenantSlug}/admin`
  if (!pathname.startsWith(base)) {
    return { kind: 'always'}
  }
  const rest = pathname.slice(base.length).replace(/\/$/, '') || '/'

  if (rest === '/' || rest === '') return { kind: 'always'}
  if (rest.startsWith('/welkom')) return { kind: 'always'}
  if (
    rest.startsWith('/retail-kassa') ||
    rest.startsWith('/retail-loyalty') ||
    rest.startsWith('/retail-aankoop') ||
    rest.startsWith('/retail-barcodes') ||
    rest.startsWith('/retail-voorraadlog') ||
    rest.startsWith('/retail-leveranciers') ||
    rest.startsWith('/retail-bestelbonnen')
  ) {
    return { kind: 'module', module: 'retail-kassa'}
  }
  if (rest.startsWith('/music')) return { kind: 'module', module: 'kassa'}
  if (rest.startsWith('/kassa-terminal')) return { kind: 'module', module: 'kassa'}
  if (rest.startsWith('/kassa')) return { kind: 'module', module: 'kassa'}
  if (rest.startsWith('/voorraad')) return { kind: 'module', module: 'voorraad'}
  if (rest.startsWith('/pincode')) return { kind: 'always'}
  if (rest.startsWith('/abonnement')) return { kind: 'module', module: 'account'}
  if (rest.startsWith('/modules')) return { kind: 'always'}

  if (
    rest.startsWith('/categorieen') ||
    rest.startsWith('/producten') ||
    rest.startsWith('/opties') ||
    rest.startsWith('/allergenen') ||
    rest.startsWith('/labels') ||
    rest.startsWith('/op-rekening')
  ) {
    return { kind: 'module', module: 'kassa'}
  }
  if (rest.startsWith('/bestellingen') || rest.startsWith('/groepen')) {
    return { kind: 'module', module: 'online-bestellingen'}
  }
  if (rest.startsWith('/betaling') || rest.startsWith('/boekhouding')) {
    return { kind: 'module', module: 'instellingen'}
  }
  if (
    rest.startsWith('/online-status') ||
    rest.startsWith('/klanten') ||
    rest.startsWith('/promoties') ||
    rest.startsWith('/whatsapp')
  ) {
    return { kind: 'module', module: 'online'}
  }
  if (rest.startsWith('/reserveringen')) {
    return { kind: 'module', module: 'reservaties'}
  }
  if (
    rest.startsWith('/personeel') ||
    rest.startsWith('/uren') ||
    rest.startsWith('/vacatures') ||
    rest.startsWith('/inklokken')
  ) {
    return { kind: 'module', module: 'personeel'}
  }
  if (
    rest.startsWith('/rapporten') ||
    rest.startsWith('/kasboek') ||
    rest.startsWith('/z-rapport') ||
    rest.startsWith('/analyse') ||
    rest.startsWith('/populair') ||
    rest.startsWith('/verkoop')
  ) {
    return { kind: 'module', module: 'rapporten'}
  }
  if (
    rest.startsWith('/profiel') ||
    rest.startsWith('/openingstijden') ||
    rest.startsWith('/levering') ||
    rest.startsWith('/cadeaubonnen') ||
    rest.startsWith('/design') ||
    rest.startsWith('/seo') ||
    rest.startsWith('/teksten') ||
    rest.startsWith('/reviews') ||
    rest.startsWith('/marketing') ||
    rest.startsWith('/qr-codes') ||
    rest.startsWith('/media') ||
    rest.startsWith('/team')
  ) {
    return { kind: 'module', module: 'website'}
  }

  return { kind: 'always'}
}
