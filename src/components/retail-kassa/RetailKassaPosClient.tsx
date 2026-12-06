'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import Link from 'next/link'
import { useLanguage } from '@/i18n'
import { getTenantSettings, type TenantSettings } from '@/lib/admin-api'
import { cache, cacheKey } from '@/lib/cache'
import {
  buildHamburgerModules,
  filterHamburgerModulesForAccess,
} from '@/lib/admin-hamburger-modules'
import { useTenantModuleFlagsContext } from '@/lib/tenant-module-flags-context'
import { createKassaThemeForLayout } from '@/lib/kassa-pos-register-ui-theme'
import { KassaModePicker } from '@/components/kassa/KassaModePicker'
import {
  KASSA_UI_APPEARANCE_TOGGLE_ENABLED,
  useKassaUiLayoutSync,
} from '@/lib/kassa-register-ui-dark-preference'
import { kassaUiLayoutUsesPosLuxury } from '@/lib/kassa-ui-layout'
import {
  RETAIL_GRAY_BTN_FACE,
  KASSA_LIGHT_CHECKOUT_BTN_FACE,
  kassaLayoutCheckoutBtnClass,
  kassaLayoutPosChrome,
  kassaLayoutChromeBtnClass,
  kassaLayoutHamburgerMenuHeaderBg,
  kassaLayoutHeaderBarClass,
  kassaLayoutHeaderQuickLinkClass,
  kassaLayoutHeaderUtilityClass,
  kassaLayoutModePickerPanelBg,
  kassaLayoutPlateBgClass,
  kassaLayoutQuickMenuTileClass,
  kassaLayoutRecessTrayClass,
  kassaLayoutTotalStripClass,
} from '@/lib/kassa-layout-chrome'
import { kassaProductImageRetryOnError } from '@/lib/kassa-img-retry'
import { KassaCartIconTrash } from '@/lib/kassa-ui-icons'
import {
  KASSA_POS_FIELD,
  KASSA_POS_RULE_BLACK,
  KASSA_POS_BTN_SHAPE,
  KASSA_SIDEBAR_FOOTER_LEFT_COL,
  KASSA_NUMPAD_PANEL_SLIDE_MOTION,
  KASSA_POS_BTN_DISABLED_SAME_LOOK,
  kassaPosRemoveButtonClass,
  kassaSpeelsGreenGlossButtonClass,
} from '@/lib/kassa-pos-surface'
import type { KassaPayOption } from '@/components/kassa/KassaPaymentModal'
import { KassaPaymentModal } from '@/components/kassa/KassaPaymentModal'
import { KassaSplitPaymentModal } from '@/components/kassa/KassaSplitPaymentModal'
import { KassaKlantschermBankPayWaitModal } from '@/components/kassa/KassaKlantschermBankPayWaitModal'
import { KassaKlantschermQrResultModal } from '@/components/kassa/KassaKlantschermQrResultModal'
import { KassaSuccessReceiptModal } from '@/components/kassa/KassaSuccessReceiptModal'
import { KassaAnalogClock } from '@/components/kassa/KassaAnalogClock'
import { KassaStaffClockModal } from '@/components/kassa/KassaStaffClockUi'
import type { KassaLastOrderReceipt, KassaPaymentMethod } from '@/lib/kassa-cart-types'
import {
  buildRetailLastOrderReceipt,
  printRetailKassaReceipt,
  tryBrowserPrintFallback,
  type RetailReceiptI18n,
} from '@/lib/retail-kassa-receipt'
import {
  applyRetailGoodsReceipt,
  applyRetailStockScanIncrement,
  commitRetailStockQty,
  completeRetailSale,
  retailCheckoutCartSignature,
  priceRetailCart,
  createRetailSkuFromScan,
  fetchRetailPosSkus,
  peekRetailPosSkusFromCache,
  invalidateRetailPosSkuCache,
  importRetailProductsBatch,
  updateRetailSkuPrice,
  parseRetailScanPayload,
  resolveRetailSkuForGoodsReceipt,
  resolveRetailSkuLookup,
  lookupRetailSkuByBarcodeFresh,
  searchRetailSkus,
  filterRetailSkusForLiveSearch,
  retailSkuInStock,
  type RetailCartLine,
  type RetailPosSku,
} from '@/lib/retail-kassa-pos'
import { subscribeRetailCatalogChanged } from '@/lib/retail-catalog-live-sync'
import { patchSkuInList, planRetailSaleStockWrites } from '@/lib/retail-pos-catalog'
import {
  createRetailWedgeSession,
  isPlausibleRetailScanCode,
  normalizeRetailWedgeCode,
} from '@/lib/retail-barcode-wedge'
import {
  retailPriceFixTypingOwnsKeyboard,
  retailProductNameLeadingCapital,
} from '@/lib/retail-price-fix-typing'
import {
  focusRetailInputWithoutSystemKeyboard,
  retailTouchShouldSuppressSystemKeyboard,
} from '@/lib/retail-system-keyboard'
import { useRetailAdminOskFieldHandlers } from '@/lib/retail-admin-osk-field'
import { useKassaAzertyOskChrome } from '@/lib/kassa-azerty-osk-context'
import { RetailPriceFixDialog } from '@/components/retail-kassa/RetailPriceFixDialog'
import { RetailPackNavPickDialog } from '@/components/retail-kassa/RetailPackNavPickDialog'
import { RetailFrozenNavSnowIcon } from '@/components/retail-kassa/RetailFrozenNavSnowIcon'
import { RetailKassaChristmasSleighOverlay } from '@/components/retail-kassa/RetailKassaChristmasSleighOverlay'
import {
  kassaSeasonalSleighEnabledForTenant,
  kassaSeasonalSleighShouldOpenQuickMenu,
} from '@/lib/kassa-seasonal-sleigh'
import { RetailFruitWeightDialog } from '@/components/retail-kassa/RetailFruitWeightDialog'
import {
  formatRetailWeightKgDisplay,
  retailPayableForWeightLine,
  retailSkuSoldByWeightKg,
  retailWeightedCartLineKey,
  type RetailKassaNav,
  type RetailKgNav,
} from '@/lib/retail-fruit-weight'
import {
  allocateRetailPromoCharges,
  formatRetailPromoReceiptNote,
  parseRetailPromo,
  retailPromoChargeableTotal,
  retailPromoFreeCount,
} from '@/lib/retail-promo'
import {
  parseRetailCsvText,
  parseRetailExcelBuffer,
  type RetailImportRow,
} from '@/lib/retail-product-import'
import { AccountMenuSessionBlock } from '@/components/AccountMenuSessionBlock'
import { LogoutSoftwareConfirmModal } from '@/components/LogoutSoftwareConfirmModal'
import { authFetch, buildShopInternalReturnPath } from '@/lib/auth-headers'
import { resolveVatRateForOrderItem } from '@/lib/order-vat'
import { buildZReportVatContext } from '@/lib/z-report-vat-context'
import { supabase } from '@/lib/supabase'
import type { RetailDiscount } from '@/lib/retail-sale-pricing'
import { extractRetailLoyaltyScanCode } from '@/lib/retail-loyalty/card-code'
import {
  retailCardHolderMatchesQuery,
  splitCustomerFullName,
} from '@/lib/retail-loyalty/card-holder-search'
import { isRetailStoreCreditScan } from '@/lib/retail-store-credit/code'
import type { RetailOrderLineForReturn, RetailStoreCreditPos } from '@/lib/retail-store-credit/types'
import {
  printRetailStoreCreditVoucher,
  tryBrowserPrintStoreCreditFallback,
  type StoreCreditVoucherPrintLabels,
} from '@/lib/retail-store-credit/print-voucher'
import type { RetailLoyaltyMemberPos, RetailLoyaltySettings } from '@/lib/retail-loyalty/types'
import {
  computeRetailLoyaltyRedeemEuroDiscount,
  maxRetailLoyaltyRedeemPoints,
} from '@/lib/retail-loyalty/redeem-math'
import {
  attemptCloseThenOrNavigate,
  applyOwnerOnlyLogoutCleanup,
  broadcastTenantOwnerLogout,
  setTerminalLogout,
} from '@/lib/session-broadcast'
import { appendKassaCloseTipToAbsoluteLoginUrl } from '@/lib/shop-login-kassa-tip'
import { isAndroidTabletPrintClient, openCashDrawer } from '@/lib/vysion-print-agent-client'
import { playClick } from '@/lib/sounds'
import {
  KassaSoundActivationScreen,
  useKassaSoundActivationGate,
} from '@/components/kassa/KassaSoundActivationGate'
import { retailCustomerInvoiceFromLoyaltyMember } from '@/lib/retail-kassa/customer-invoice-receipt'
import { useKassaStaffClockPos } from '@/lib/use-kassa-staff-clock-pos'
import type { KassaCustomerDisplayMessage } from '@/lib/kassa-customer-display'
import { buildRetailCustomerDisplayLines } from '@/lib/kassa-customer-display-retail'
import type { KlantschermBankPayPending } from '@/lib/kassa-klantscherm-bank-pay'
import { useKassaKlantschermBroadcast } from '@/hooks/useKassaKlantschermBroadcast'
import { retailKlantschermBroadcastEnabled } from '@/lib/kassa-klantscherm-pos-gate'
import { ensureKlantschermPopupOpen } from '@/lib/open-klantscherm-popup'
import { useRetailKlantschermGuard } from '@/hooks/useRetailKlantschermGuard'

const RETAIL_NUMPAD_KEYS = ['7', '8', '9', '+', '4', '5', '6', '-', '1', '2', '3', '×', 'C', '0', '.', '='] as const

type RetailKassaMode = 'sales' | 'stockCount' | 'goodsReceipt' | 'exchangeCredit'

type StockActivityLine = {
  key: string
  sku: RetailPosSku
  delta: number
  mode: 'stockCount' | 'goodsReceipt'
}

const KASSA_HEADER_QUICK_LINK_LABEL = 'text-[11px] leading-snug sm:text-xs'

const RETAIL_TRAY_TILE_SIZE_CLASS =
  'flex h-full min-h-[4.25rem] w-full min-w-0 items-center justify-center overflow-hidden break-words px-1 py-1 text-center text-[11px] font-bold leading-tight sm:min-h-[4.5rem] sm:px-1.5 sm:text-xs'

type RetailGrayTrayTile =
  | { key: string; kind: 'logout'; labelKey: string; submenuIds: string[] }
  | { key: string; kind: 'link'; hrefSuffix: string; labelKey: string; submenuIds: string[] }
  | { key: string; kind: 'loyaltyNoCard'; labelKey: string }
  | { key: string; kind: 'exchangeCredit'; labelKey: string }

const RETAIL_GRAY_TRAY_TILES: RetailGrayTrayTile[] = [
  {
    key: 'logout',
    kind: 'logout',
    labelKey: 'retailKassaPage.trayTileLogout',
    submenuIds: [],
  },
  {
    key: 'addProduct',
    kind: 'link',
    hrefSuffix: '/producten?mode=retail',
    labelKey: 'retailKassaPage.trayTileAddProduct',
    submenuIds: ['sm_kassa_producten', 'sm_retail_kassa_producten'],
  },
  {
    key: 'phoneIntake',
    kind: 'link',
    hrefSuffix: '/producten/intake',
    labelKey: 'retailKassaPage.trayTilePhoneIntake',
    submenuIds: ['sm_retail_product_intake', 'sm_retail_kassa_producten'],
  },
  {
    key: 'salesOverview',
    kind: 'link',
    hrefSuffix: '/verkoop',
    labelKey: 'retailKassaPage.trayTileSalesOverview',
    submenuIds: ['sm_rpt_verkoop'],
  },
  {
    key: 'clock',
    kind: 'link',
    hrefSuffix: '/inklokken',
    labelKey: 'retailKassaPage.trayTileClockInOut',
    submenuIds: ['sm_personeel_inuitklokken'],
  },
  {
    key: 'staff',
    kind: 'link',
    hrefSuffix: '/personeel',
    labelKey: 'retailKassaPage.trayTileStaff',
    submenuIds: ['sm_personeel_team'],
  },
  {
    key: 'loyaltyNoCard',
    kind: 'loyaltyNoCard',
    labelKey: 'retailKassaPage.trayTileLoyaltyNoCard',
  },
  {
    key: 'loyaltyAdmin',
    kind: 'link',
    hrefSuffix: '/retail-loyalty',
    labelKey: 'retailKassaPage.trayTileLoyaltyAdmin',
    submenuIds: ['sm_retail_loyalty'],
  },
  {
    key: 'exchangeCredit',
    kind: 'exchangeCredit',
    labelKey: 'retailKassaPage.trayTileExchangeCredit',
  },
]

export function RetailKassaPosClient({ tenant }: { tenant: string }) {
  const baseUrl = `/shop/${tenant}/admin`
  const { t, locale } = useLanguage()
  const { layout: kassaLayout, dark: appearanceDark, setLayout: setKassaLayout } =
    useKassaUiLayoutSync(tenant)
  const kassaPlateBgClass = kassaLayoutPlateBgClass(kassaLayout)
  const kassaRecessTrayClass = kassaLayoutRecessTrayClass(kassaLayout)
  const ui = useMemo(() => createKassaThemeForLayout(kassaLayout), [kassaLayout])

  const { soundActivated, activateSound } = useKassaSoundActivationGate(tenant)
  const azertyOsk = useKassaAzertyOskChrome()
  const customerOskField = useRetailAdminOskFieldHandlers()

  const {
    moduleAccess,
    enabledModulesJson,
    featureLabelPrinting,
    loading: moduleFlagsLoading,
  } = useTenantModuleFlagsContext()

  const filteredHamburgerModules = useMemo(() => {
    const all = buildHamburgerModules(baseUrl, tenant)
    if (moduleFlagsLoading) return []
    return filterHamburgerModulesForAccess(
      all,
      moduleAccess,
      featureLabelPrinting,
      enabledModulesJson,
    )
  }, [baseUrl, tenant, moduleFlagsLoading, moduleAccess, featureLabelPrinting, enabledModulesJson])

  const quickMenuAllowedSubmenuIds = useMemo(
    () => new Set(filteredHamburgerModules.flatMap((m) => m.items.map((i) => i.id))),
    [filteredHamburgerModules],
  )

  const scanRef = useRef<HTMLInputElement>(null)
  const articleSearchActiveRef = useRef(false)
  const barcodeCaptureRef = useRef<HTMLInputElement>(null)
  const scanQueueRef = useRef<string[]>([])
  const recentWedgeRef = useRef<{ code: string; at: number }>({ code: '', at: 0 })
  const acceptRetailScanRef = useRef<(code: string) => void>(() => {})
  const scanBarRef = useRef<HTMLDivElement>(null)
  const cartScrollRef = useRef<HTMLDivElement>(null)
  const listScrollTargetRef = useRef<string | null>(null)
  const [listScrollTick, setListScrollTick] = useState(0)

  const [tenantInfo, setTenantInfo] = useState<TenantSettings | null>(null)
  const staffClockEnabled = !!tenantInfo?.kassa_staff_clock_enabled
  const retailSeasonalSleighEnabled = kassaSeasonalSleighEnabledForTenant(
    tenant,
    tenantInfo?.retail_kassa_seasonal_sleigh_enabled,
  )
  const staffClockErrorText = useCallback(
    (code: string) => {
      const key = `staffClock.errors.${code}`
      const msg = t(key)
      return msg === key ? t('staffClock.errors.unknown') : msg
    },
    [t],
  )
  const {
    activeKassaStaff,
    clockedInStaff,
    showKassaStaffClockButton,
    blockSaleWithoutStaffIfNeeded,
    openStaffClockModal,
    startStaffSales,
    selectActiveKassaStaff,
    staffClockOpen,
    setStaffClockOpen,
    staffClockList,
    staffClockListLoading,
    staffClockBusy,
    staffClockPinModal,
    setStaffClockPinModal,
    staffClockPinInput,
    setStaffClockPinInput,
    staffClockPinError,
    setStaffClockPinError,
    staffClockPinReqGen,
    setStaffClockBusy,
    submitStaffClockPin,
  } = useKassaStaffClockPos({
    tenant,
    staffClockEnabled,
    staffClockErrorText,
    t,
  })
  const [skus, setSkus] = useState<RetailPosSku[]>(
    () => peekRetailPosSkusFromCache(tenant) ?? [],
  )
  const [loading, setLoading] = useState(
    () => (peekRetailPosSkusFromCache(tenant)?.length ?? 0) === 0,
  )
  const [scanValue, setScanValue] = useState('')
  const [cart, setCart] = useState<RetailCartLine[]>([])
  const [paying, setPaying] = useState(false)
  const [lastOrderReceipt, setLastOrderReceipt] = useState<KassaLastOrderReceipt | null>(null)
  const [showSuccessModal, setShowSuccessModal] = useState(false)
  const [successReceiptPrintBusy, setSuccessReceiptPrintBusy] = useState(false)
  const [lastSaleCustomerEmail, setLastSaleCustomerEmail] = useState<string | null>(null)
  const [draftBonPrinting, setDraftBonPrinting] = useState(false)
  const [printAgentFallbackHtml, setPrintAgentFallbackHtml] = useState<string | null>(null)
  const [thermalPrintBanner, setThermalPrintBanner] = useState<string | null>(null)
  const [hamburgerOpen, setHamburgerOpen] = useState(false)
  const [hamburgerSubOpen, setHamburgerSubOpen] = useState<string | null>(null)
  const [logoutSoftwareConfirmOpen, setLogoutSoftwareConfirmOpen] = useState(false)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [showSplitModal, setShowSplitModal] = useState(false)
  const [splitCash, setSplitCash] = useState(0)
  const [splitCard, setSplitCard] = useState(0)
  const [klantschermBankPayPending, setKlantschermBankPayPending] =
    useState<KlantschermBankPayPending | null>(null)
  const paymentModalOpenRef = useRef(false)
  const [mode, setMode] = useState<RetailKassaMode>('sales')
  const [stockActivity, setStockActivity] = useState<StockActivityLine[]>([])
  const [stockBusy, setStockBusy] = useState(false)
  /** Schermtoetsenbord alleen na expliciete tik op «Artikel zoeken». */
  const [articleSearchActive, setArticleSearchActive] = useState(false)
  /** Meerdere treffers na «Zoeken». Eén treffer gaat meteen in de mand. */
  const [articleSearchResults, setArticleSearchResults] = useState<RetailPosSku[]>([])
  /** Lijst onder het zoekveld, al vanaf de eerste letter. */
  const [liveSearchHits, setLiveSearchHits] = useState<RetailPosSku[]>([])
  const [articleSearchModalOpen, setArticleSearchModalOpen] = useState(false)
  const [priceFixSku, setPriceFixSku] = useState<RetailPosSku | null>(null)
  const [priceFixSuggestedName, setPriceFixSuggestedName] = useState<string | null>(null)
  const [priceFixSaving, setPriceFixSaving] = useState(false)
  const [lastScannedSku, setLastScannedSku] = useState<RetailPosSku | null>(null)
  const [selectedListLineKey, setSelectedListLineKey] = useState<string | null>(null)
  const priceFixNameInputRef = useRef<HTMLInputElement>(null)
  const priceFixInputRef = useRef<HTMLInputElement>(null)
  const priceFixOpenRef = useRef(false)
  const priceFixSkuRef = useRef<RetailPosSku | null>(null)
  const priceFixNameRef = useRef('')
  const skusRef = useRef<RetailPosSku[]>(skus)
  const payLockRef = useRef(false)
  const retailCheckoutCartSigRef = useRef('')
  const retailCheckoutClientUuidRef = useRef<string | null>(null)
  const stockSyncChainRef = useRef(Promise.resolve())
  const stockSyncGenRef = useRef(0)
  const stockBusyRef = useRef(false)
  const csvImportInputRef = useRef<HTMLInputElement>(null)
  const excelImportInputRef = useRef<HTMLInputElement>(null)
  const [importPreview, setImportPreview] = useState<RetailImportRow[]>([])
  const [importModalOpen, setImportModalOpen] = useState(false)
  const [importBusy, setImportBusy] = useState(false)
  const [importHighlight, setImportHighlight] = useState<'csv' |  'excel'| null>(null)
  const [kassaNavOpen, setKassaNavOpen] = useState<RetailKassaNav | null>(null)
  const [quickMenuOpen, setQuickMenuOpen] = useState(() =>
    kassaSeasonalSleighShouldOpenQuickMenu(tenant),
  )
  const retailSleighTilesReady = useMemo(
    () =>
      retailSeasonalSleighEnabled &&
      soundActivated &&
      mode === 'sales' &&
      quickMenuOpen,
    [retailSeasonalSleighEnabled, soundActivated, mode, quickMenuOpen],
  )
  const [numpadPanelVisible, setNumpadPanelVisible] = useState(false)
  const [numpadValue, setNumpadValue] = useState('')
  const [addOkFlash, setAddOkFlash] = useState(false)
  const addOkFlashTimersRef = useRef<ReturnType<typeof setTimeout>[]>([])
  const [loyaltyEnabled, setLoyaltyEnabled] = useState(true)
  const [loyaltySettings, setLoyaltySettings] = useState<Pick<
    RetailLoyaltySettings,
    'redeem_enabled' |  'redeem_points_per_euro'
  >>({
    redeem_enabled: true,
    redeem_points_per_euro: 100,
  })
  const [linkedLoyaltyMember, setLinkedLoyaltyMember] = useState<RetailLoyaltyMemberPos | null>(
    null,
  )
  const [customerListOpen, setCustomerListOpen] = useState(false)
  const [customerQuery, setCustomerQuery] = useState('')
  const [cardHolders, setCardHolders] = useState<RetailLoyaltyMemberPos[]>([])
  const [customerListLoading, setCustomerListLoading] = useState(false)
  const [customerDeletingId, setCustomerDeletingId] = useState<string | null>(null)
  const [customerEditSaving, setCustomerEditSaving] = useState(false)
  const [customerEdit, setCustomerEdit] = useState<{
    memberId: string
    firstName: string
    lastName: string
    street: string
    postalCode: string
    city: string
    btwNumber: string
    phone: string
    email: string
  } | null>(null)
  const [loyaltyScanFeedback, setLoyaltyScanFeedback] = useState<string | null>(null)
  const loyaltyScanFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [loyaltyRedeemPoints, setLoyaltyRedeemPoints] = useState(0)
  const [loyaltyRedeemModalOpen, setLoyaltyRedeemModalOpen] = useState(false)
  const [loyaltyRedeemDraft, setLoyaltyRedeemDraft] = useState('')
  const [linkedStoreCredit, setLinkedStoreCredit] = useState<RetailStoreCreditPos | null>(null)
  const [linkedGiftCard, setLinkedGiftCard] = useState<{
    id: string
    code: string
    remaining_amount: number
  } | null>(null)
  const [ticketDiscount, setTicketDiscount] = useState<RetailDiscount | null>(null)
  const [wantInvoice, setWantInvoice] = useState(false)
  const [discountOpen, setDiscountOpen] = useState<null | 'line' | 'ticket'>(null)
  const [discountKind, setDiscountKind] = useState<'percent' | 'amount'>('percent')
  const [discountDraft, setDiscountDraft] = useState('')
  const [saleCategories, setSaleCategories] = useState<
    { id?: string | null; name?: string | null; default_btw_percentage?: number | null }[]
  >([])
  const [exchangeOrderNumberDraft, setExchangeOrderNumberDraft] = useState('')
  const [exchangeOrderLines, setExchangeOrderLines] = useState<RetailOrderLineForReturn[] | null>(
    null,
  )
  const [exchangeReturnQty, setExchangeReturnQty] = useState<Record<string, number>>({})
  const [exchangeLookupBusy, setExchangeLookupBusy] = useState(false)
  const [exchangeIssueBusy, setExchangeIssueBusy] = useState(false)

  const reload = useCallback(async (options?: { fresh?: boolean }) => {
    if (skusRef.current.length === 0 || options?.fresh) setLoading(true)
    const list = await fetchRetailPosSkus(tenant, options?.fresh ? { fresh: true } : undefined)
    setSkus(list)
    skusRef.current = list
    if (supabase) {
      const { data } = await supabase
        .from('menu_categories')
        .select('id, name, default_btw_percentage')
        .eq('tenant_slug', tenant)
      if (data) setSaleCategories(data)
    }
    setLoading(false)
  }, [tenant])

  useEffect(() => {
    skusRef.current = skus
  }, [skus])

  useEffect(() => {
    if (!kassaNavOpen) return
    void reload({ fresh: true })
  }, [kassaNavOpen, reload])

  useEffect(() => {
    return subscribeRetailCatalogChanged(tenant, () => {
      void reload({ fresh: true })
    })
  }, [tenant, reload])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void reload({ fresh: true })
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [reload])

  const resetRetailCheckoutAttempt = useCallback(() => {
    retailCheckoutCartSigRef.current = ''
    retailCheckoutClientUuidRef.current = null
  }, [])

  useEffect(() => {
    if (cart.length === 0) {
      payLockRef.current = false
      resetRetailCheckoutAttempt()
    }
  }, [cart.length, resetRetailCheckoutAttempt])

  useEffect(() => {
    return () => {
      for (const id of addOkFlashTimersRef.current) clearTimeout(id)
      addOkFlashTimersRef.current = []
      if (loyaltyScanFeedbackTimerRef.current) clearTimeout(loyaltyScanFeedbackTimerRef.current)
    }
  }, [])

  const refreshTenantInfo = useCallback(() => {
    cache.invalidate(cacheKey('tenant_settings', tenant))
    return getTenantSettings(tenant).then(setTenantInfo)
  }, [tenant])

  useEffect(() => {
    void reload()
    void refreshTenantInfo()
    void authFetch(`/api/retail/loyalty/settings?tenant=${encodeURIComponent(tenant)}`)
      .then((r) => r.json())
      .then(
        (j: {
          ok?: boolean
          settings?: Partial<RetailLoyaltySettings>
        }) => {
          if (j.ok && j.settings) {
            setLoyaltyEnabled(!!j.settings.enabled)
            setLoyaltySettings({
              redeem_enabled: j.settings.redeem_enabled !== false,
              redeem_points_per_euro: Number(j.settings.redeem_points_per_euro) || 100,
            })
          }
        },
      )
      .catch(() => {})
  }, [reload, tenant, refreshTenantInfo])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      void refreshTenantInfo()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refreshTenantInfo])

  useEffect(() => {
    if (mode === 'sales' && cart.length > 0) setNumpadPanelVisible(false)
  }, [cart.length, mode])

  useEffect(() => {
    const html = document.documentElement
    const body = document.body
    html.classList.add('vysion-kassa-root')
    body.classList.add('vysion-kassa-root')
    if (appearanceDark) html.classList.add('kassa-dark-appearance')
    else html.classList.remove('kassa-dark-appearance')
    if (kassaLayout === 'speels') html.classList.add('kassa-speels-layout')
    else html.classList.remove('kassa-speels-layout')
    return () => {
      html.classList.remove('kassa-dark-appearance', 'kassa-speels-layout', 'vysion-kassa-root')
      body.classList.remove('vysion-kassa-root')
    }
  }, [appearanceDark, kassaLayout])

  useEffect(() => {
    priceFixOpenRef.current = priceFixSku != null
    priceFixSkuRef.current = priceFixSku
  }, [priceFixSku])

  const focusBarcodeCapture = useCallback(() => {
    if (priceFixOpenRef.current) return
    if (priceFixNameInputRef.current && document.activeElement === priceFixNameInputRef.current) return
    if (priceFixInputRef.current && document.activeElement === priceFixInputRef.current) return
    const el = barcodeCaptureRef.current
    if (!el) return
    // Focus voor de handscanner, zonder schermtoetsenbord.
    el.readOnly = true
    el.setAttribute('inputmode', 'none')
    el.focus({ preventScroll: true })
  }, [])

  const applyArticleSearchDomInactive = useCallback((el: HTMLInputElement) => {
    articleSearchActiveRef.current = false
    el.readOnly = true
    el.setAttribute('inputmode', 'none')
  }, [])

  const applyArticleSearchDomActive = useCallback((el: HTMLInputElement) => {
    articleSearchActiveRef.current = true
    el.readOnly = false
    el.setAttribute('inputmode', 'none')
  }, [])

  const closeArticleSearchKeyboard = useCallback(
    (opts?: { dismissOsk?: boolean }) => {
      articleSearchActiveRef.current = false
      setArticleSearchActive(false)
      setLiveSearchHits([])
      const el = scanRef.current
      if (el) applyArticleSearchDomInactive(el)
      el?.blur()
      if (opts?.dismissOsk !== false) azertyOsk?.dismiss()
      focusBarcodeCapture()
    },
    [applyArticleSearchDomInactive, azertyOsk, focusBarcodeCapture],
  )

  const releaseScanFocus = useCallback(() => {
    setScanValue('')
    if (barcodeCaptureRef.current) barcodeCaptureRef.current.value = ''
    if (priceFixOpenRef.current) return
    if (articleSearchActiveRef.current) {
      closeArticleSearchKeyboard()
    } else {
      requestAnimationFrame(() => focusBarcodeCapture())
    }
  }, [closeArticleSearchKeyboard, focusBarcodeCapture])

  const showLoyaltyScanError = useCallback((message: string) => {
    setLoyaltyScanFeedback(message)
    if (loyaltyScanFeedbackTimerRef.current) clearTimeout(loyaltyScanFeedbackTimerRef.current)
    loyaltyScanFeedbackTimerRef.current = setTimeout(() => {
      setLoyaltyScanFeedback(null)
      loyaltyScanFeedbackTimerRef.current = null
    }, 4500)
  }, [])

  const openArticleSearchKeyboard = useCallback(() => {
    const el = scanRef.current
    if (!el) return
    /** Ref vóór focus — anders blur van barcode-capture → releaseScanFocus sluit keyboard. */
    articleSearchActiveRef.current = true
    setArticleSearchActive(true)
    applyArticleSearchDomActive(el)
    focusRetailInputWithoutSystemKeyboard(el)
    window.requestAnimationFrame(() => {
      if (!azertyOsk?.visible) azertyOsk?.toggleKeyboard()
    })
  }, [applyArticleSearchDomActive, azertyOsk])

  const azertyOskWasVisibleRef = useRef(false)
  useEffect(() => {
    const visible = azertyOsk?.visible === true
    const wasVisible = azertyOskWasVisibleRef.current
    azertyOskWasVisibleRef.current = visible
    if (wasVisible && !visible && articleSearchActiveRef.current) {
      closeArticleSearchKeyboard({ dismissOsk: false })
    }
  }, [azertyOsk?.visible, closeArticleSearchKeyboard])

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (!retailTouchShouldSuppressSystemKeyboard(e.pointerType)) return
      const root = document.querySelector('[data-testid="retail-kassa-app"]')
      if (!(root instanceof HTMLElement)) return
      const target = e.target
      if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return
      if (!root.contains(target)) return
      if (target instanceof HTMLInputElement && target.type === 'file') return
      if (target === barcodeCaptureRef.current) return
      if (priceFixOpenRef.current) return
      if (target.readOnly && target !== scanRef.current) return
      e.preventDefault()
      if (target === scanRef.current) {
        openArticleSearchKeyboard()
        return
      }
      focusRetailInputWithoutSystemKeyboard(target)
      window.requestAnimationFrame(() => {
        if (!azertyOsk?.visible) azertyOsk?.toggleKeyboard()
      })
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [openArticleSearchKeyboard, azertyOsk])

  useLayoutEffect(() => {
    if (!soundActivated) return
    setArticleSearchActive(false)
    const active = document.activeElement
    if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
      active.blur()
    }
    const el = scanRef.current
    if (el) applyArticleSearchDomInactive(el)
    el?.blur()
    focusBarcodeCapture()
  }, [applyArticleSearchDomInactive, focusBarcodeCapture, soundActivated])

  useEffect(() => {
    return () => {
      scanRef.current?.blur()
    }
  }, [])

  const promoCharges = useMemo(
    () =>
      allocateRetailPromoCharges(
        cart.map((l) => ({
          key: l.sku.lineKey,
          productId: l.sku.productId,
          unitPrice: l.sku.price,
          quantity: l.quantity,
          promoBuy: l.sku.promoBuy,
          promoFree: l.sku.promoFree,
          promoFrom: l.sku.promoFrom,
          promoUntil: l.sku.promoUntil,
          promoPartnerId: l.sku.promoPartnerId,
        })),
      ),
    [cart],
  )
  const cartTotal = useMemo(
    () => cart.reduce((s, l) => s + (promoCharges.get(l.sku.lineKey)?.payable ?? 0), 0),
    [cart, promoCharges],
  )

  const loyaltyDiscountEuro = useMemo(() => {
    if (!loyaltyEnabled || !linkedLoyaltyMember || loyaltyRedeemPoints <= 0) return 0
    if (!loyaltySettings.redeem_enabled) return 0
    return computeRetailLoyaltyRedeemEuroDiscount(
      loyaltyRedeemPoints,
      loyaltySettings.redeem_points_per_euro,
    )
  }, [
    cartTotal,
    linkedLoyaltyMember,
    loyaltyEnabled,
    loyaltyRedeemPoints,
    loyaltySettings.redeem_enabled,
    loyaltySettings.redeem_points_per_euro,
  ])

  const storeCreditEuro = useMemo(() => {
    if (!linkedStoreCredit) return 0
    return Math.round(Math.max(0, linkedStoreCredit.amount_remaining) * 100) / 100
  }, [linkedStoreCredit])

  const saleVatContext = useMemo(
    () =>
      buildZReportVatContext(
        tenant,
        saleCategories,
        skus.map((sku) => ({ id: sku.productId, category_id: sku.category_id, name: sku.name })),
        tenantInfo?.country,
        tenantInfo?.btw_number,
        tenantInfo?.btw_percentage,
      ),
    [tenant, saleCategories, skus, tenantInfo],
  )

  const cartForPrice = useMemo(
    () =>
      cart.map((line) => ({
        ...line,
        sku: {
          ...line.sku,
          vatRate: resolveVatRateForOrderItem(
            {
              name: line.sku.name,
              product_id: line.sku.productId,
              category_id: line.sku.category_id,
            },
            tenantInfo?.btw_percentage ?? 21,
            'TAKEAWAY',
            saleVatContext,
          ),
        },
      })),
    [cart, saleVatContext, tenantInfo?.btw_percentage],
  )

  const customerPercent = Number(linkedLoyaltyMember?.discount_percent) || 0
  const salePrice = useMemo(
    () =>
      priceRetailCart(cartForPrice, {
        loyaltyDiscountEuro,
        storeCreditEuro,
        giftCardEuro: linkedGiftCard?.remaining_amount ?? 0,
        customerPercent,
        ticketDiscount,
        tenantVatRate: tenantInfo?.btw_percentage ?? 21,
      }),
    [
      cartForPrice,
      loyaltyDiscountEuro,
      storeCreditEuro,
      linkedGiftCard,
      customerPercent,
      ticketDiscount,
      tenantInfo?.btw_percentage,
    ],
  )

  const payTotal = salePrice.total

  const exchangeCreditIssueTotal = useMemo(() => {
    if (!exchangeOrderLines) return 0
    let sum = 0
    for (const line of exchangeOrderLines) {
      const q = Math.min(
        line.quantityReturnable,
        Math.max(0, Math.floor(exchangeReturnQty[line.lineKey] ?? 0)),
      )
      sum += line.price * q
    }
    return Math.round(sum * 100) / 100
  }, [exchangeOrderLines, exchangeReturnQty])

  useEffect(() => {
    if (!linkedLoyaltyMember || loyaltyRedeemPoints <= 0) return
    const maxPts = maxRetailLoyaltyRedeemPoints(
      linkedLoyaltyMember.points_balance,
      cartTotal,
      loyaltySettings.redeem_points_per_euro,
    )
    if (loyaltyRedeemPoints > maxPts) setLoyaltyRedeemPoints(maxPts)
  }, [
    cartTotal,
    linkedLoyaltyMember,
    loyaltyRedeemPoints,
    loyaltySettings.redeem_points_per_euro,
  ])

  useEffect(() => {
    if (!linkedLoyaltyMember) setLoyaltyRedeemPoints(0)
  }, [linkedLoyaltyMember])

  const paymentMethodOptions = useMemo<KassaPayOption[]>(
    () => [
      { method: 'CASH', label: t('kassaApp.payCash'), icon: '', color: '#10b981'},
      { method: 'CARD', label: t('kassaApp.payCard'), icon: '', color: '#3b82f6'},
      { method: 'IDEAL', label: t('kassaApp.payIdeal'), icon: '', color: '#ec4899'},
      { method: 'BANCONTACT', label: t('kassaApp.payBancontact'), icon: '', color: '#f59e0b'},
    ],
    [t],
  )

  const receiptLabels = useMemo<RetailReceiptI18n>(
    () => ({
      defaultBusinessName: t('kassaApp.defaultBusinessName'),
      orderTypeTakeaway: t('kassaReceipt.orderTypeTakeaway'),
      receiptNo: t('kassaReceipt.receiptNo'),
      invoiceTitle: t('kassaReceipt.invoiceTitle'),
      invoiceNo: t('kassaReceipt.invoiceNo'),
      customerVatLabel: (vatNumber) =>
        t('kassaReceipt.customerVatLabel').replace('{vatNumber}', vatNumber),
      telPrefix: t('kassaReceipt.telPrefix'),
      subtotal: t('kassaReceipt.subtotal'),
      vatLabel: (rate) => t('kassaReceipt.vat').replace('{rate}', String(rate)),
      total: t('kassaReceipt.total'),
      paidWith: t('kassaReceipt.paidWith'),
      payCash: t('kassaApp.payCash'),
      payCard: t('kassaApp.payCard'),
      payIdeal: t('kassaApp.payIdeal'),
      payBancontact: t('kassaApp.payBancontact'),
      paidSplit: (cash, card) =>
        t('kassaReceipt.paidSplit').replace('{cash}', cash).replace('{card}', card),
      businessVatLabel: (vatNumber) =>
        t('kassaReceipt.businessVatLabel').replace('{vatNumber}', vatNumber),
      thanks: t('kassaReceipt.thanks'),
      draftBanner: t('kassaReceipt.draftBanner'),
      draftNotPaid: t('kassaReceipt.draftNotPaid'),
      draftFooter: t('kassaReceipt.draftFooter'),
      loyaltyPassLabel: (name) => t('retailKassaPage.receiptLoyaltyPass').replace('{name}', name),
      loyaltyEarnedLine: (points) =>
        t('retailKassaPage.receiptLoyaltyEarned').replace('{points}', String(points)),
      loyaltyRedeemedLine: (points) =>
        t('retailKassaPage.receiptLoyaltyRedeemed').replace('{points}', String(points)),
      loyaltyBalanceLine: (points) =>
        t('retailKassaPage.receiptLoyaltyBalance').replace('{points}', String(points)),
      helpedByIntro: t('retailKassaPage.receiptHelpedByIntro'),
      receiptBonNrPrefix: t('retailKassaPage.receiptBonNrPrefix'),
      receiptDocumentTitle: t('retailKassaPage.receiptDocumentTitle'),
      sectionOrderBar: t('retailKassaPage.sectionOrderBar'),
      sectionTotalBar: t('retailKassaPage.sectionTotalBar'),
      sectionVatBar: t('retailKassaPage.sectionVatBar'),
      receivedLabel: t('retailKassaPage.receivedLabel'),
      changeLabel: t('retailKassaPage.changeLabel'),
      payPin: t('retailKassaPage.payPin'),
      paymentMethodLine: (method) =>
        t('retailKassaPage.paymentMethodLine').replace('{method}', method),
      vatSingleLabel: t('retailKassaPage.vatSingleLabel'),
      vatColBtwPct: t('retailKassaPage.vatColBtwPct'),
      vatColBtw: t('retailKassaPage.vatColBtw'),
      vatColExcl: t('retailKassaPage.vatColExcl'),
      vatColIncl: t('retailKassaPage.vatColIncl'),
      thanksFarewell: t('retailKassaPage.thanksFarewell'),
      receiptDiscount: t('retailKassaPage.receiptDiscount'),
      promoThirdFree: t('retailKassaPage.promoThirdFree'),
      promoLine: t('retailKassaPage.promoLine'),
    }),
    [t],
  )

  const businessTitle =
    tenantInfo?.business_name ||
    tenant.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')

  const klantschermEnabled = retailKlantschermBroadcastEnabled(
    !!moduleAccess['retail-kassa'],
    enabledModulesJson,
  )

  const klantschermMessageRef = useRef<() => KassaCustomerDisplayMessage>(() => ({
    v: 1,
    phase: 'idle',
    tenantSlug: tenant,
    businessName: businessTitle,
  }))

  const {
    customerDisplayShowQr,
    setCustomerDisplayShowQr,
    customerDisplayThankYou,
    showKlantschermThankYou,
    klantschermQrPayAlert,
    setKlantschermQrPayAlert,
  } = useKassaKlantschermBroadcast({
    tenant,
    klantschermEnabled,
    tenantReady: tenantInfo != null,
    businessName: businessTitle,
    t,
    messageRef: klantschermMessageRef,
    syncDeps: [
      cart,
      salePrice,
      payTotal,
      showPaymentModal,
      showSplitModal,
      klantschermBankPayPending,
      tenantInfo?.btw_percentage,
      splitCard,
    ],
    listenQrPayStatus: true,
    profile: 'retail',
  })

  useRetailKlantschermGuard(tenant, klantschermEnabled)

  useLayoutEffect(() => {
    klantschermMessageRef.current = (): KassaCustomerDisplayMessage => {
      const totalInclVat = Math.round(payTotal * 100) / 100
      const lines = buildRetailCustomerDisplayLines(cart, salePrice)
      const thankYouActive =
        customerDisplayThankYou !== null && Date.now() < customerDisplayThankYou.until

      if (thankYouActive && customerDisplayThankYou) {
        return {
          v: 1,
          phase: 'thankYou',
          tenantSlug: tenant,
          businessName: businessTitle,
          totalInclVat: customerDisplayThankYou.total,
        }
      }
      if (
        cart.length === 0 &&
        !showPaymentModal &&
        !showSplitModal &&
        !klantschermBankPayPending
      ) {
        return { v: 1, phase: 'idle', tenantSlug: tenant, businessName: businessTitle }
      }
      if (
        (showPaymentModal || showSplitModal || klantschermBankPayPending) &&
        cart.length > 0
      ) {
        const fallbackVat = tenantInfo?.btw_percentage ?? 21
        const vatLines =
          salePrice.vatSplit.length > 1
            ? salePrice.vatSplit.map((v) => ({ rate: v.rate, amount: v.tax }))
            : undefined
        const vatRate = salePrice.vatSplit.length === 1 ? salePrice.vatSplit[0].rate : fallbackVat
        const qrPayAmount =
          klantschermBankPayPending?.kind === 'split'
            ? Math.round(klantschermBankPayPending.card * 100) / 100
            : showSplitModal && splitCard > 0
              ? Math.round(splitCard * 100) / 100
              : totalInclVat
        const showKlantschermQr =
          customerDisplayShowQr &&
          (klantschermBankPayPending != null ||
            (showSplitModal ? splitCard > 0 : showPaymentModal))
        return {
          v: 1,
          phase: 'checkout',
          tenantSlug: tenant,
          businessName: businessTitle,
          lines,
          subtotalExVat: salePrice.subtotalExcl,
          vatRate,
          vatAmount: salePrice.totalTax,
          ...(vatLines ? { vatLines } : {}),
          totalInclVat,
          showKlantschermQr,
          qrPayAmount,
        }
      }
      if (cart.length > 0) {
        return {
          v: 1,
          phase: 'cart',
          tenantSlug: tenant,
          businessName: businessTitle,
          lines,
          totalInclVat,
        }
      }
      return { v: 1, phase: 'idle', tenantSlug: tenant, businessName: businessTitle }
    }
  }, [
    tenant,
    businessTitle,
    cart,
    salePrice,
    payTotal,
    showPaymentModal,
    showSplitModal,
    klantschermBankPayPending,
    customerDisplayShowQr,
    customerDisplayThankYou,
    tenantInfo?.btw_percentage,
    splitCard,
  ])

  useEffect(() => {
    if (showPaymentModal && !paymentModalOpenRef.current) {
      setCustomerDisplayShowQr(false)
    }
    paymentModalOpenRef.current = showPaymentModal
  }, [showPaymentModal, setCustomerDisplayShowQr])

  useEffect(() => {
    if (!showSplitModal) return
    setCustomerDisplayShowQr(splitCard > 0)
  }, [showSplitModal, splitCard, setCustomerDisplayShowQr])

  const headerFileBtnClass = (active: boolean) =>
    `inline-flex shrink-0 items-center gap-1.5 px-2 py-1.5 transition-colors sm:gap-2 sm:px-3 sm:py-1.5 font-bold text-[11px] leading-tight sm:text-xs ${kassaLayoutChromeBtnClass(kassaLayout, active)}`

  /** Zelfde maat als Menu-knop in de titelbalk. */
  const retailTopNavShellClass =
    'inline-flex shrink-0 touch-manipulation items-center justify-center whitespace-nowrap px-3 py-2 font-bold text-[11px] leading-tight transition-colors sm:px-4 sm:py-2.5 sm:text-xs min-h-[2.35rem] sm:min-h-[2.6rem]'
  const retailTopNavBtnClass = (selected: boolean) =>
    `${retailTopNavShellClass} ${kassaLayoutChromeBtnClass(kassaLayout, selected)}`
  const retailTopNavLinkClass = `${retailTopNavShellClass} ${kassaLayoutChromeBtnClass(kassaLayout, false)}`
  const retailScanRowBtnClass = (selected: boolean) =>
    `${retailTopNavShellClass} ${kassaLayoutChromeBtnClass(kassaLayout, selected)}`
  /** Toevoegen + OK:zelfde breedte (past op langste label). */
  const retailScanRowActionSizeClass =
    'min-w-[7.25rem] w-[7.25rem] max-w-[7.25rem] justify-center sm:min-w-[7.75rem] sm:w-[7.75rem] sm:max-w-[7.75rem]'
  const retailScanRowActionBtnClass = (selected: boolean) =>
    `${retailScanRowBtnClass(selected)} ${retailScanRowActionSizeClass}`

  /** Zelfde groen als Afrekenen, zonder groene sweep; tekst wit + topnav-formaat. */
  const retailFruitTopNavBtnClass = kassaUiLayoutUsesPosLuxury(kassaLayout)
    ? `${retailTopNavShellClass} min-w-[7.25rem] px-4 !text-white sm:min-w-[8rem] sm:px-6 rounded-xl ${kassaSpeelsGreenGlossButtonClass(false)} ${KASSA_POS_BTN_DISABLED_SAME_LOOK}`
    : `${retailTopNavShellClass} min-w-[7.25rem] px-4 text-white sm:min-w-[8rem] sm:px-6 rounded-xl font-bold ${KASSA_LIGHT_CHECKOUT_BTN_FACE}`

  const retailDiepvriesTopNavBtnClass = (selected: boolean) => {
    const skyFace = selected
      ? 'bg-sky-500 ring-2 ring-sky-200/90 shadow-[0_0_18px_rgba(56,189,248,0.55)]'
      : 'bg-sky-400 active:bg-sky-500 [@media(hover:hover)]:hover:bg-sky-500'
    return `${retailTopNavShellClass} min-w-[7.25rem] max-w-[11rem] px-3 text-white sm:min-w-[9.5rem] sm:max-w-none sm:px-4 rounded-xl font-bold whitespace-normal text-center leading-tight ${skyFace}`
  }

  const retailFooterRemoveBtnClass = kassaUiLayoutUsesPosLuxury(kassaLayout)
    ? kassaPosRemoveButtonClass(kassaLayoutPosChrome(kassaLayout))
    : 'rounded-xl bg-red-900 font-bold text-white active:bg-red-950 [@media(hover:hover)]:hover:bg-red-800 disabled:opacity-50'

  const headerQuickLinkBtnClass = kassaLayoutHeaderQuickLinkClass(kassaLayout)

  const headerUtilityBtnClass = (selected: boolean) =>
    kassaLayoutHeaderUtilityClass(kassaLayout, selected)

  const kassaSidebarActionLabelClass =
    'text-center text-base font-semibold leading-tight tracking-[0.03em] sm:text-[17px]'
  const retailSidebarFooterActionMinH = 'min-h-[3.35rem] sm:min-h-[3.65rem]'
  const retailSidebarFooterPrimaryMinH = 'min-h-[4.25rem] sm:min-h-[4.5rem]'

  const barHasLines =
    mode === 'sales'
      ? cart.length > 0
      : stockActivity.length > 0

  const selectedPreviewSku = useMemo(() => {
    const skuStillInList = (sku: RetailPosSku) =>
      mode === 'sales'
        ? cart.some((l) => l.sku.lineKey === sku.lineKey)
        : stockActivity.some((r) => r.sku.lineKey === sku.lineKey)

    if (selectedListLineKey) {
      if (mode === 'sales') {
        const line = cart.find((l) => l.sku.lineKey === selectedListLineKey)
        if (line) return line.sku
      } else {
        const row = stockActivity.find((r) => r.key === selectedListLineKey)
        if (row) return row.sku
      }
    }
    if (lastScannedSku && skuStillInList(lastScannedSku)) return lastScannedSku
    return null
  }, [selectedListLineKey, cart, stockActivity, mode, lastScannedSku])

  const scanBarRowGridClass =
    'grid w-full min-w-[42rem] grid-cols-[minmax(5.5rem,1fr)_minmax(6rem,1.6fr)_minmax(2.5rem,0.5fr)_minmax(2.5rem,0.5fr)_minmax(2.75rem,0.55fr)_minmax(3.25rem,0.65fr)_2.75rem] items-center gap-1.5 sm:gap-2'

  /** Scan-/lijstregels: altijd wit vlak, zwarte tekst (ook nieuwe scans). */
  const retailListBarShellClass =
    'rounded-lg border border-black/10 bg-white text-black shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
  const retailListBarSelectedClass =
    'border-2 border-[#3b8fd4] border-b-[5px] border-b-[#1565b8] bg-[#b8ddf7] shadow-[0_0_0_2px_rgba(88,204,255,0.65),0_0_22px_rgba(43,127,201,0.55)] ring-2 ring-[#58CCFF]/70'
  const retailListBarRemoveBtnClass =
    'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-black/20 bg-neutral-100 text-base font-bold leading-none text-black hover:bg-neutral-200'

  function queueListScroll(lineKey: string) {
    listScrollTargetRef.current = lineKey
    setListScrollTick((n) => n + 1)
  }

  useLayoutEffect(() => {
    const target = listScrollTargetRef.current
    if (!target) return
    listScrollTargetRef.current = null
    const scan = scanBarRef.current
    const cart = cartScrollRef.current
    const scanRow = scan?.querySelector(`[data-retail-scan-line="${target}"]`)
    const cartRow = cart?.querySelector(`[data-retail-cart-line="${target}"]`)
    scanRow?.scrollIntoView({ block: 'nearest', inline: 'nearest'})
    cartRow?.scrollIntoView({ block: 'nearest', inline: 'nearest'})
  }, [listScrollTick])

  function removeStockActivityLine(activityKey: string) {
    playClick()
    setStockActivity((prev) => {
      const removed = prev.find((row) => row.key === activityKey)
      const next = prev.filter((row) => row.key !== activityKey)
      if (removed && !next.some((r) => r.sku.lineKey === removed.sku.lineKey)) {
        setLastScannedSku((s) => (s?.lineKey === removed.sku.lineKey ? null : s))
      }
      return next
    })
    setSelectedListLineKey((prev) => (prev === activityKey ? null : prev))
    releaseScanFocus()
  }

  function renderScanBarRow(
    key: string,
    sku: RetailPosSku,
    opts?: {
      quantity?: number
      stockNote?: string
      onRemove?: () => void
      onSelect?: () => void
    },
  ) {
    const barcode = sku.barcode || sku.article_number || '—'
    const stock =
      opts?.stockNote ??
      (sku.track_stock ? String(sku.stock_quantity) : t('retailKassaPage.stockNotTracked'))
    const qty = Math.max(1, opts?.quantity ?? 1)
    const name = qty > 1 ? `${sku.name} × ${qty}`: sku.name
    const promo = parseRetailPromo(sku.promoBuy, sku.promoFree)
    const pooled = opts?.quantity != null ? promoCharges.get(key) : undefined
    const lineTotal = pooled ? pooled.payable : retailPromoChargeableTotal(sku.price, qty, promo)
    const freeQty = pooled ? pooled.freeQty : retailPromoFreeCount(qty, promo)
    const promoNote =
      promo && freeQty > 0
        ? formatRetailPromoReceiptNote(promo.buy, promo.free, freeQty, {
            thirdFree: t('retailKassaPage.promoThirdFree'),
            line: t('retailKassaPage.promoLine'),
          })
        : null
    const selected = selectedListLineKey === key
    return (
      <div
        key={key}
        role="button"
        tabIndex={0}
        data-retail-scan-line={key}
        aria-pressed={selected}
        onClick={() => (opts?.onSelect ? opts.onSelect() : selectRetailListLine(key, sku))}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            if (opts?.onSelect) opts.onSelect()
            else selectRetailListLine(key, sku)
          }
        }}
        className={`${scanBarRowGridClass} ${retailListBarShellClass} shrink-0 cursor-pointer touch-manipulation px-3 py-2.5 transition-[background-color,box-shadow,border-color] sm:px-4 sm:py-3 text-[11px] sm:text-sm ${
          selected ? retailListBarSelectedClass : 'hover:bg-neutral-50'
        }`}
        data-retail-line-selected={selected ? 'true': undefined}
      >
        <span className="truncate font-mono tabular-nums text-black/85">{barcode}</span>
        <span className="truncate font-semibold text-black">{name}</span>
        <span className="truncate text-black/75">{sku.size_label || '—'}</span>
        <span className="truncate text-black/75">{sku.color_label || '—'}</span>
        <span className="truncate tabular-nums text-black/75">{stock}</span>
        <span className="truncate tabular-nums font-semibold text-black">
          €{lineTotal.toFixed(2)}
          {promoNote ? <span className="block text-[10px] font-semibold text-emerald-700">{promoNote}</span> : null}
        </span>
        {opts?.onRemove ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              opts.onRemove?.()
            }}
            aria-label={t('retailKassaPage.removeLine')}
            className={retailListBarRemoveBtnClass}
          >
            ×
          </button>
        ) : (
          <span aria-hidden className="w-8 shrink-0" />
        )}
      </div>
    )
  }

  function switchMode(next: RetailKassaMode) {
    if (next === mode) return
    playClick()
    setMode(next)
    setStockActivity([])
    setSelectedListLineKey(null)
    setArticleSearchResults([])
    setArticleSearchModalOpen(false)
    closeArticleSearchKeyboard()
    if (next !== 'exchangeCredit') {
      setExchangeOrderLines(null)
      setExchangeReturnQty({})
    }
  }

  function openExchangeCreditMode() {
    switchMode('exchangeCredit')
    setExchangeOrderNumberDraft('')
    setExchangeOrderLines(null)
    setExchangeReturnQty({})
    closeArticleSearchKeyboard()
  }

  function storeCreditErrorText(code: string): string {
    const snakeToKey: Record<string, string> = {
      unknown: 'storeCreditErrorUnknown',
      order_not_found: 'storeCreditErrorOrderNotFound',
      order_not_paid: 'storeCreditErrorOrderNotPaid',
      order_is_credit_note: 'storeCreditErrorOrderIsCreditNote',
      no_items: 'storeCreditErrorNoItems',
      already_fully_returned: 'storeCreditErrorAlreadyFullyReturned',
      invalid_order_number: 'storeCreditErrorInvalidOrderNumber',
      qty_exceeds_returnable: 'storeCreditErrorQtyExceedsReturnable',
      empty_return: 'storeCreditErrorEmptyReturn',
      not_found: 'storeCreditErrorNotFound',
      depleted: 'storeCreditErrorDepleted',
      void: 'storeCreditErrorVoid',
      invalid_code: 'storeCreditErrorInvalidCode',
      insufficient_balance: 'storeCreditErrorInsufficientBalance',
      store_credit_redeem_failed: 'storeCreditErrorRedeemFailed',
    }
    const key = snakeToKey[code] ?? 'storeCreditErrorUnknown'
    return t(`retailKassaPage.${key}`)
  }

  async function loadExchangeOrder() {
    const n = parseInt(exchangeOrderNumberDraft.replace(/\D/g, ''), 10)
    if (!(n > 0)) {
      alert(t('retailKassaPage.exchangeInvalidOrderNumber'))
      return
    }
    setExchangeLookupBusy(true)
    try {
      const res = await authFetch(
        `/api/retail/store-credit/order?tenant=${encodeURIComponent(tenant)}&orderNumber=${n}`,
      )
      const data = (await res.json()) as {
        ok?: boolean
        error?: string
        lines?: RetailOrderLineForReturn[]
      }
      if (!data.ok || !data.lines) {
        alert(storeCreditErrorText(data.error || 'unknown'))
        setExchangeOrderLines(null)
        return
      }
      setExchangeOrderLines(data.lines)
      const qty: Record<string, number> = {}
      for (const line of data.lines) {
        if (line.quantityReturnable > 0) qty[line.lineKey] = 0
      }
      setExchangeReturnQty(qty)
    } finally {
      setExchangeLookupBusy(false)
    }
  }

  async function issueExchangeStoreCredit() {
    if (!exchangeOrderLines || exchangeIssueBusy) return
    const orderNum = parseInt(exchangeOrderNumberDraft.replace(/\D/g, ''), 10)
    if (!(orderNum > 0)) return
    const returnLines = exchangeOrderLines
      .map((line) => ({
        lineKey: line.lineKey,
        quantity: Math.min(
          line.quantityReturnable,
          Math.max(0, Math.floor(exchangeReturnQty[line.lineKey] ?? 0)),
        ),
      }))
      .filter((r) => r.quantity > 0)
    if (returnLines.length === 0) {
      alert(t('retailKassaPage.exchangePickReturnQty'))
      return
    }
    setExchangeIssueBusy(true)
    try {
      const res = await authFetch('/api/retail/store-credit/issue', {
        method: 'POST',
        body: JSON.stringify({
          tenantSlug: tenant,
          sourceOrderNumber: orderNum,
          returnLines,
          kassaStaffId: activeKassaStaff?.id ?? null,
        }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        error?: string
        credit?: RetailStoreCreditPos
        creditNoteOrderNumber?: number
      }
      if (!data.ok || !data.credit) {
        alert(storeCreditErrorText(data.error || 'unknown'))
        return
      }
      const returnedItems = returnLines.flatMap((r) => {
        const line = exchangeOrderLines.find((l) => l.lineKey === r.lineKey)
        if (!line) return []
        return [
          {
            product_id: line.product_id,
            variant_id: line.variant_id,
            name: line.name,
            price: line.price,
            quantity: r.quantity,
          },
        ]
      })
      const printLabels: StoreCreditVoucherPrintLabels = {
        creditNoteTitle: t('retailKassaPage.storeCreditPrintCreditNoteTitle'),
        storeCreditTitle: t('retailKassaPage.storeCreditPrintStoreCreditTitle'),
        sourceReceipt: (n) =>
          t('retailKassaPage.storeCreditPrintSourceReceipt').replace('{n}', String(n)),
        creditNoteNo: (n) =>
          t('retailKassaPage.storeCreditPrintCreditNoteNo').replace('{n}', String(n)),
        amountLine: (euro) =>
          t('retailKassaPage.storeCreditPrintAmountLine').replace('{euro}', euro),
        noCashRefund: t('retailKassaPage.storeCreditPrintNoCashRefund'),
        scanHint: t('retailKassaPage.storeCreditPrintScanHint'),
        thanks: t('retailKassaPage.storeCreditPrintThanks'),
      }
      const printRes = await printRetailStoreCreditVoucher({
        tenantInfo,
        creditCode: data.credit.credit_code,
        amount: data.credit.amount_initial,
        sourceOrderNumber: data.credit.source_order_number,
        creditNoteOrderNumber: data.creditNoteOrderNumber,
        returnedItems,
        labels: printLabels,
        locale,
      })
      if (!printRes.ok && printRes.fallbackHtml) {
        tryBrowserPrintStoreCreditFallback(printRes.fallbackHtml)
      }
      setLinkedStoreCredit(data.credit)
      alert(t('retailKassaPage.exchangeIssueOk'))
      switchMode('sales')
      void reload({ fresh: true })
    } finally {
      setExchangeIssueBusy(false)
    }
  }

  async function linkStoreCreditFromScan(raw: string) {
    const res = await authFetch(
      `/api/retail/store-credit/lookup?tenant=${encodeURIComponent(tenant)}&code=${encodeURIComponent(raw)}`,
    )
    const data = (await res.json()) as { ok?: boolean; error?: string; credit?: RetailStoreCreditPos }
    if (data.ok && data.credit) {
      setLinkedStoreCredit(data.credit)
      flashAddOkButton()
      return true
    }
    alert(storeCreditErrorText(data.error || 'unknown'))
    return false
  }

  function focusRetailListLine(lineKey: string, sku: RetailPosSku) {
    setSelectedListLineKey(lineKey)
    setLastScannedSku(sku)
  }

  function selectRetailListLine(lineKey: string, sku: RetailPosSku) {
    playClick()
    focusRetailListLine(lineKey, sku)
  }

  function renderRetailPlateTiles() {
    const tileClass = `${kassaLayoutQuickMenuTileClass(kassaLayout)} ${RETAIL_TRAY_TILE_SIZE_CLASS} touch-manipulation select-none`
    return RETAIL_GRAY_TRAY_TILES.map((tile) => {
      const label = t(tile.labelKey)
      if (tile.kind === 'loyaltyNoCard') {
        if (!loyaltyEnabled || mode !== 'sales') return null
        return (
          <button
            key={tile.key}
            type="button"
            onClick={() => {
              playClick()
              setLinkedLoyaltyMember(null)
              setLoyaltyRedeemPoints(0)
              closeArticleSearchKeyboard()
              focusBarcodeCapture()
            }}
            className={tileClass}
          >
            {label}
          </button>
        )
      }
      if (tile.kind === 'exchangeCredit') {
        return (
          <button
            key={tile.key}
            type="button"
            data-testid="retail-tile-exchange-credit"
            onClick={() => {
              playClick()
              openExchangeCreditMode()
            }}
            className={`${tileClass} ${mode === 'exchangeCredit'? 'ring-2 ring-sky-400': ''}`}
          >
            {label}
          </button>
        )
      }
      const enabled =
        tile.kind === 'logout' || tile.submenuIds.some((id) => quickMenuAllowedSubmenuIds.has(id))
      if (tile.kind === 'logout') {
        return (
          <button
            key={tile.key}
            type="button"
            onClick={() => {
              playClick()
              setLogoutSoftwareConfirmOpen(true)
            }}
            className={tileClass}
          >
            {label}
          </button>
        )
      }
      if (!enabled) {
        return (
          <button key={tile.key} type="button" disabled className={tileClass}>
            {label}
          </button>
        )
      }
      if (tile.key === 'clock' && showKassaStaffClockButton) {
        return (
          <button
            key={tile.key}
            type="button"
            onClick={() => {
              closeArticleSearchKeyboard()
              openStaffClockModal()
            }}
            className={tileClass}
          >
            {label}
          </button>
        )
      }
      return (
        <Link
          key={tile.key}
          href={`${baseUrl}${tile.hrefSuffix}`}
          prefetch={false}
          className={tileClass}
          onClick={() => playClick()}
        >
          {label}
        </Link>
      )
    })
  }

  function clearAddOkFlashTimers() {
    for (const id of addOkFlashTimersRef.current) clearTimeout(id)
    addOkFlashTimersRef.current = []
    setAddOkFlash(false)
  }

  /** Drie zichtbare groene flitsen — lang genoeg om te zien na scan/toevoegen. */
  function flashAddOkButton() {
    clearAddOkFlashTimers()
    const onMs = 520
    const offMs = 480
    const flashes = 3
    let delay = 0
    const schedule = (fn: () => void, ms: number) => {
      addOkFlashTimersRef.current.push(setTimeout(fn, ms))
    }
    for (let i = 0; i < flashes; i++) {
      schedule(() => setAddOkFlash(true), delay)
      delay += onMs
      schedule(() => setAddOkFlash(false), delay)
      delay += offMs
    }
  }

  function pushStockActivity(
    sku: RetailPosSku,
    delta: number,
    activityMode: 'stockCount' |  'goodsReceipt',
  ) {
    const key = `${sku.lineKey}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    focusRetailListLine(key, sku)
    setStockActivity((prev) => [...prev, { key, sku, delta, mode: activityMode }])
    queueListScroll(key)
    flashAddOkButton()
  }

  function replaceSkuInCatalog(next: RetailPosSku) {
    setSkus((prev) => patchSkuInList(prev, next))
  }

  /** Onbekende EAN: snel aanmaken (prijs 0), naam via API op achtergrond. */
  async function importSkuFromBarcode(code: string): Promise<RetailPosSku | null> {
    const trimmed = code.trim()
    if (!trimmed) return null

    const digits = trimmed.replace(/\D/g, '')
    const fallbackName = digits.length >= 8 ? `EAN ${digits}` : trimmed

    const res = await createRetailSkuFromScan(tenant, {
      barcode: trimmed,
      name: fallbackName,
      price: 0,
    })
    if (!res.ok) return null

    const list = await fetchRetailPosSkus(tenant, { fresh: true })
    setSkus(list)
    skusRef.current = list
    const sku = resolveRetailSkuLookup(list, trimmed) ?? res.sku ?? null

    const storeBarcode = sku?.barcode ?? digits
    void prefetchEanNameForPriceFix(trimmed, storeBarcode)

    return sku
  }

  function prefetchEanNameForPriceFix(scanned: string, storeBarcode: string | null) {
    void (async () => {
      try {
        const r = await fetch(`/api/retail/ean-lookup?ean=${encodeURIComponent(scanned)}`, {
          signal: AbortSignal.timeout(4000),
        })
        if (!r.ok) return
        const lookup = (await r.json()) as { name?: string; price?: number | null }
        const better = lookup.name?.trim()
        if (!better || /^EAN\s+\d+$/i.test(better)) return
        if (priceFixOpenRef.current && priceFixSkuRef.current?.barcode === storeBarcode) {
          const cur = priceFixNameRef.current.trim()
          if (!cur || /^EAN\s+\d+$/i.test(cur)) {
            setPriceFixSuggestedName(better)
          }
        }
      } catch {
        /* lookup optioneel */
      }
    })()
  }

  function syncCatalogFromScanLookup(catalog: RetailPosSku[]) {
    setSkus(catalog)
    skusRef.current = catalog
  }

  async function resolveOrImportSku(code: string): Promise<RetailPosSku | null> {
    const { sku, catalog } = await lookupRetailSkuByBarcodeFresh(tenant, code)
    syncCatalogFromScanLookup(catalog)
    if (sku) return sku
    return importSkuFromBarcode(code)
  }

  const visibleCardHolders = useMemo(
    () => cardHolders.filter((member) => retailCardHolderMatchesQuery(member, customerQuery)),
    [cardHolders, customerQuery],
  )

  async function openCustomerList() {
    playClick()
    if (articleSearchActiveRef.current) closeArticleSearchKeyboard()
    setCustomerListOpen(true)
    setCustomerQuery('')
    setCustomerListLoading(true)
    try {
      const res = await authFetch(
        `/api/retail/loyalty/members?tenant=${encodeURIComponent(tenant)}`,
      )
      const data = (await res.json()) as { ok?: boolean; members?: RetailLoyaltyMemberPos[] }
      setCardHolders(res.ok && data.ok && Array.isArray(data.members) ? data.members : [])
    } catch {
      setCardHolders([])
    } finally {
      setCustomerListLoading(false)
    }
  }

  function pickCardHolder(member: RetailLoyaltyMemberPos) {
    setLinkedLoyaltyMember(member)
    setLoyaltyRedeemPoints(0)
    setCustomerListOpen(false)
    setCustomerQuery('')
    setCustomerEdit(null)
    if (mode !== 'sales') switchMode('sales')
    else playClick()
    flashAddOkButton()
  }

  function openCustomerEdit(member: RetailLoyaltyMemberPos) {
    playClick()
    const parts = splitCustomerFullName(member.customer_name || member.display_name)
    setCustomerEdit({
      memberId: member.id,
      firstName: member.first_name?.trim() || parts.firstName,
      lastName: member.last_name?.trim() || parts.lastName,
      street: member.customer_address ?? '',
      postalCode: member.customer_postal_code ?? '',
      city: member.customer_city ?? '',
      btwNumber: member.customer_btw_number ?? '',
      phone: member.phone ?? '',
      email: member.email ?? '',
    })
  }

  async function saveCustomerEdit() {
    if (!customerEdit) return
    setCustomerEditSaving(true)
    try {
      const res = await authFetch('/api/retail/loyalty/members', {
        method: 'PATCH',
        body: JSON.stringify({
          tenantSlug: tenant,
          memberId: customerEdit.memberId,
          first_name: customerEdit.firstName.trim(),
          last_name: customerEdit.lastName.trim(),
          phone: customerEdit.phone.trim() || null,
          email: customerEdit.email.trim() || null,
          address: customerEdit.street.trim() || null,
          postal_code: customerEdit.postalCode.trim() || null,
          city: customerEdit.city.trim() || null,
          btw_number: customerEdit.btwNumber.trim() || null,
        }),
      })
      const json = (await res.json()) as { ok?: boolean }
      if (!res.ok || !json.ok) {
        alert(t('retailKassaPage.customersSaveError'))
        return
      }
      const memberId = customerEdit.memberId
      setCustomerEdit(null)
      const listRes = await authFetch(
        `/api/retail/loyalty/members?tenant=${encodeURIComponent(tenant)}`,
      )
      const data = (await listRes.json()) as { ok?: boolean; members?: RetailLoyaltyMemberPos[] }
      const next = listRes.ok && data.ok && Array.isArray(data.members) ? data.members : cardHolders
      setCardHolders(next)
      const fresh = next.find((row) => row.id === memberId)
      setLinkedLoyaltyMember((current) =>
        current?.id === memberId ? fresh ?? current : current,
      )
    } catch {
      alert(t('retailKassaPage.customersSaveError'))
    } finally {
      setCustomerEditSaving(false)
    }
  }

  async function deleteCardHolder(member: RetailLoyaltyMemberPos) {
    const name = cardHolderLabel(member)
    if (!window.confirm(t('retailKassaPage.customersDeleteConfirm').replace('{name}', name))) return
    playClick()
    setCustomerDeletingId(member.id)
    try {
      const res = await authFetch('/api/retail/loyalty/members', {
        method: 'DELETE',
        body: JSON.stringify({ tenantSlug: tenant, memberId: member.id }),
      })
      const json = (await res.json()) as { ok?: boolean }
      if (!res.ok || !json.ok) {
        alert(t('retailKassaPage.customersDeleteError'))
        return
      }
      setCardHolders((list) => list.filter((row) => row.id !== member.id))
      if (customerEdit?.memberId === member.id) setCustomerEdit(null)
      if (linkedLoyaltyMember?.id === member.id) {
        setLinkedLoyaltyMember(null)
        setLoyaltyRedeemPoints(0)
      }
    } catch {
      alert(t('retailKassaPage.customersDeleteError'))
    } finally {
      setCustomerDeletingId(null)
    }
  }

  function cardHolderLabel(member: RetailLoyaltyMemberPos): string {
    return (
      member.customer_name?.trim() ||
      member.display_name?.trim() ||
      member.card_code
    )
  }

  async function linkLoyaltyCardFromScan(raw: string) {
    const cardCode = extractRetailLoyaltyScanCode(raw)
    if (!cardCode) return false
    setLoyaltyScanFeedback(null)
    const res = await authFetch(
      `/api/retail/loyalty/lookup?tenant=${encodeURIComponent(tenant)}&code=${encodeURIComponent(cardCode)}`,
    )
    let data: { ok?: boolean; member?: RetailLoyaltyMemberPos } = {}
    try {
      data = (await res.json()) as typeof data
    } catch {
      data = {}
    }
    if (res.ok && data.ok && data.member) {
      setLinkedLoyaltyMember(data.member)
      setLoyaltyRedeemPoints(0)
      flashAddOkButton()
      return true
    }
    showLoyaltyScanError(t('retailLoyalty.cardNotFound'))
    return false
  }

  function openLoyaltyRedeemModal() {
    if (!linkedLoyaltyMember || !loyaltySettings.redeem_enabled) return
    playClick()
    const maxPts = maxRetailLoyaltyRedeemPoints(
      linkedLoyaltyMember.points_balance,
      cartTotal,
      loyaltySettings.redeem_points_per_euro,
    )
    setLoyaltyRedeemDraft(String(loyaltyRedeemPoints > 0 ? loyaltyRedeemPoints : maxPts))
    setLoyaltyRedeemModalOpen(true)
  }

  function applyLoyaltyRedeemModal() {
    const raw = loyaltyRedeemDraft.replace(/\D/g, '')
    const pts = raw ? Math.max(0, parseInt(raw, 10)) : 0
    if (!linkedLoyaltyMember) {
      setLoyaltyRedeemModalOpen(false)
      return
    }
    const maxPts = maxRetailLoyaltyRedeemPoints(
      linkedLoyaltyMember.points_balance,
      cartTotal,
      loyaltySettings.redeem_points_per_euro,
    )
    setLoyaltyRedeemPoints(Math.min(pts, maxPts))
    setLoyaltyRedeemModalOpen(false)
    focusBarcodeCapture()
  }

  function clearLoyaltyRedeem() {
    setLoyaltyRedeemPoints(0)
    setLoyaltyRedeemDraft('')
  }

  function settleBarcodeScan() {
    stockBusyRef.current = false
    setStockBusy(false)
    releaseScanFocus()
    const next = scanQueueRef.current.shift()
    if (next) void processBarcode(next)
  }

  function acceptRetailScan(code: string) {
    const trimmed = normalizeRetailWedgeCode(code)
    if (!trimmed) return
    const now = Date.now()
    if (trimmed === recentWedgeRef.current.code && now - recentWedgeRef.current.at < 700) return
    recentWedgeRef.current = { code: trimmed, at: now }
    if (barcodeCaptureRef.current) barcodeCaptureRef.current.value = ''
    void processBarcode(trimmed)
  }
  acceptRetailScanRef.current = acceptRetailScan

  async function processBarcode(code: string) {
    const trimmed = normalizeRetailWedgeCode(code)
    if (!trimmed) return
    if (!isPlausibleRetailScanCode(trimmed)) {
      alert(t('retailKassaPage.barcodeScanUnreadable'))
      return
    }
    if (stockBusyRef.current) {
      const queued = scanQueueRef.current
      if (queued[queued.length - 1] !== trimmed) queued.push(trimmed)
      return
    }

    const loyaltyCode =
      mode === 'sales' && loyaltyEnabled ? extractRetailLoyaltyScanCode(trimmed) : null

    if (loyaltyCode) {
      stockBusyRef.current = true
      setStockBusy(true)
      try {
        await linkLoyaltyCardFromScan(trimmed)
      } finally {
        settleBarcodeScan()
      }
      return
    }

    if (mode === 'sales' && isRetailStoreCreditScan(trimmed)) {
      stockBusyRef.current = true
      setStockBusy(true)
      try {
        await linkStoreCreditFromScan(trimmed)
      } finally {
        settleBarcodeScan()
      }
      return
    }

    if (mode === 'sales') {
      if (blockSaleWithoutStaffIfNeeded()) return
      stockBusyRef.current = true
      setStockBusy(true)
      try {
        const fresh = await lookupRetailSkuByBarcodeFresh(tenant, trimmed)
        syncCatalogFromScanLookup(fresh.catalog)
        if (fresh.sku) {
          addToCart(fresh.sku, 1)
          return
        }
        const giftRes = await authFetch(
          `/api/retail/backoffice?tenant=${encodeURIComponent(tenant)}&op=gift&code=${encodeURIComponent(trimmed)}`,
        )
        const gift = (await giftRes.json()) as {
          ok?: boolean
          card?: { id: string; code: string; remaining_amount: number }
        }
        if (gift.ok && gift.card) {
          setLinkedGiftCard(gift.card)
          return
        }
        const hit = await resolveOrImportSku(trimmed)
        if (hit) addToCart(hit, 1)
        else alert(t('retailKassaPage.autoScanImportError'))
      } finally {
        settleBarcodeScan()
      }
      return
    }

    const payload = parseRetailScanPayload(trimmed)
    const lookupCode = payload.lookupCode || trimmed
    const fresh = await lookupRetailSkuByBarcodeFresh(tenant, lookupCode)
    syncCatalogFromScanLookup(fresh.catalog)
    let hit =
      mode === 'goodsReceipt'
        ? fresh.sku ?? resolveRetailSkuForGoodsReceipt(fresh.catalog, payload)
        : fresh.sku
    if (!hit) {
      hit = await importSkuFromBarcode(lookupCode)
    }
    if (!hit) {
      alert(t('retailKassaPage.barcodeNotFound'))
      return
    }

    stockBusyRef.current = true
    setStockBusy(true)
    try {
      if (mode === 'stockCount') {
        const res = await applyRetailStockScanIncrement(tenant, hit)
        if (!res.ok || !res.sku) {
          alert(t('retailKassaPage.stockUpdateError'))
          return
        }
        replaceSkuInCatalog(res.sku)
        pushStockActivity(res.sku, 1, 'stockCount')
        void authFetch('/api/retail/backoffice', {
          method: 'POST',
          body: JSON.stringify({
            op: 'stock.record',
            tenantSlug: tenant,
            lines: [{
              productId: res.sku.productId,
              variantId: res.sku.variantId,
              skuName: res.sku.name,
              reason: 'count',
              delta: 1,
              quantityAfter: res.sku.stock_quantity,
              quantityBefore: res.sku.stock_quantity - 1,
              lowStockThreshold: res.sku.low_stock_threshold,
            }],
          }),
        }).catch(() => undefined)
      } else {
        const res = await applyRetailGoodsReceipt(tenant, hit, payload)
        if (!res.ok || !res.sku) {
          alert(t('retailKassaPage.stockUpdateError'))
          return
        }
        replaceSkuInCatalog(res.sku)
        pushStockActivity(res.sku, payload.quantity, 'goodsReceipt')
        void authFetch('/api/retail/backoffice', {
          method: 'POST',
          body: JSON.stringify({
            op: 'stock.record',
            tenantSlug: tenant,
            lines: [{
              productId: res.sku.productId,
              variantId: res.sku.variantId,
              skuName: res.sku.name,
              reason: 'goods_receipt',
              delta: payload.quantity,
              quantityAfter: res.sku.stock_quantity,
              quantityBefore: res.sku.stock_quantity - payload.quantity,
              lowStockThreshold: res.sku.low_stock_threshold,
            }],
          }),
        }).catch(() => undefined)
      }
    } finally {
      settleBarcodeScan()
    }
  }

  function openPriceFixModal(sku: RetailPosSku) {
    setPriceFixSuggestedName(null)
    priceFixNameRef.current = ''
    setPriceFixSku(sku)
    priceFixOpenRef.current = true
    priceFixSkuRef.current = sku
  }

  async function savePriceFix(nameRaw: string, priceRaw: string) {
    if (!priceFixSku || priceFixSaving) return
    const name = retailProductNameLeadingCapital(nameRaw.trim())
    if (!name) {
      alert(t('retailKassaPage.unknownScanNameRequired'))
      return
    }
    const price = Number.parseFloat(priceRaw.replace(',', '.'))
    if (!Number.isFinite(price) || price < 0) {
      alert(t('retailKassaPage.unknownScanPriceRequired'))
      return
    }
    setPriceFixSaving(true)
    try {
      const res = await updateRetailSkuPrice(tenant, priceFixSku, price, name)
      if (!res.ok || !res.sku) {
        alert(t('retailKassaPage.priceFixError'))
        return
      }
      replaceSkuInCatalog(res.sku)
      focusRetailListLine(res.sku.lineKey, res.sku)
      queueListScroll(res.sku.lineKey)
      setCart((prev) =>
        prev.map((l) => (l.sku.lineKey === res.sku!.lineKey ? { ...l, sku: res.sku! } : l)),
      )
      setPriceFixSku(null)
      setPriceFixSuggestedName(null)
      priceFixNameRef.current = ''
      priceFixOpenRef.current = false
      priceFixSkuRef.current = null
      releaseScanFocus()
    } finally {
      setPriceFixSaving(false)
    }
  }

  function cancelPriceFix() {
    if (priceFixSaving) return
    playClick()
    const sku = priceFixSku
    setPriceFixSku(null)
    setPriceFixSuggestedName(null)
    priceFixNameRef.current = ''
    priceFixOpenRef.current = false
    priceFixSkuRef.current = null
    if (sku) {
      setCart((prev) =>
        prev.filter((l) => !(l.sku.lineKey === sku.lineKey && l.sku.price <= 0)),
      )
    }
    releaseScanFocus()
  }

  const handleNumpad = useCallback((key: string) => {
    setNumpadValue((prev) => {
      if (key === 'C') return ''
      if (key === '=') {
        try {
          const expr = prev.replace(/×/g, '*')
          // eslint-disable-next-line no-new-func
          const result = Function('"use strict"; return ('+ expr + ')')()
          return String(result)
        } catch {
          return prev
        }
      }
      if (['+', '-', '×'].includes(key)) {
        if (prev && !['+', '-', '×'].some((op) => prev.endsWith(op))) return prev + key
        return prev
      }
      if (key === '.') {
        const parts = prev.split(/[+\-×]/)
        if (!parts[parts.length - 1]?.includes('.')) return prev + '.'
        return prev
      }
      return prev + key
    })
  }, [])

  function addCustomAmountFromNumpad() {
    const amount = parseFloat(numpadValue)
    if (!(amount > 0)) return
    playClick()
    const key = `custom-${Date.now()}`
    const sku: RetailPosSku = {
      lineKey: key,
      productId: key,
      variantId: null,
      name: t('kassaApp.addAmount').replace('{amount}', amount.toFixed(2)),
      description: '',
      price: Math.round(amount * 100) / 100,
      image_url: '',
      article_number: null,
      barcode: null,
      size_label: null,
      color_label: null,
      track_stock: false,
      stock_quantity: 0,
      low_stock_threshold: 0,
      category_id: null,
    }
    setCart((prev) => {
      queueMicrotask(flashAddOkButton)
      return [...prev, { sku, quantity: 1 }]
    })
    focusRetailListLine(key, sku)
    queueListScroll(key)
    setNumpadValue('')
    setNumpadPanelVisible(false)
    releaseScanFocus()
  }

  function toggleNumpadPanel() {
    playClick()
    if (articleSearchActiveRef.current) closeArticleSearchKeyboard()
    setNumpadPanelVisible((v) => !v)
    focusBarcodeCapture()
  }

  function addToCart(sku: RetailPosSku, qty = 1) {
    if (blockSaleWithoutStaffIfNeeded()) return
    if (!retailSkuInStock(sku, qty)) {
      alert(t('retailKassaPage.outOfStock'))
      return
    }
    setCart((prev) => {
      const i = prev.findIndex((l) => l.sku.lineKey === sku.lineKey)
      if (i < 0) {
        const next = [...prev, { sku, quantity: qty }]
        queueMicrotask(flashAddOkButton)
        return next
      }
      const next = [...prev]
      const merged = next[i].quantity + qty
      if (!retailSkuInStock(sku, merged)) {
        alert(t('retailKassaPage.outOfStock'))
        return prev
      }
      next[i] = { ...next[i], quantity: merged }
      queueMicrotask(flashAddOkButton)
      return next
    })
    focusRetailListLine(sku.lineKey, sku)
    queueListScroll(sku.lineKey)
    if (sku.price <= 0) {
      openPriceFixModal(sku)
    } else {
      releaseScanFocus()
    }
  }

  function addFruitKgToCart(sku: RetailPosSku, weightKg: number) {
    if (blockSaleWithoutStaffIfNeeded()) return
    if (!retailSkuSoldByWeightKg(sku)) return
    const kg = Math.round(weightKg * 1000) / 1000
    if (!(kg > 0)) return
    if (!retailSkuInStock(sku, kg)) {
      alert(t('retailKassaPage.outOfStock'))
      return
    }
    playClick()
    const lineKey = retailWeightedCartLineKey(sku)
    const lineSku: RetailPosSku = { ...sku, lineKey }
    setCart((prev) => {
      queueMicrotask(flashAddOkButton)
      return [...prev, { sku: lineSku, quantity: kg }]
    })
    focusRetailListLine(lineKey, lineSku)
    queueListScroll(lineKey)
    releaseScanFocus()
  }

  function updateQty(lineKey: string, qty: number) {
    const row = cart.find((l) => l.sku.lineKey === lineKey)
    const minQty = row && retailSkuSoldByWeightKg(row.sku) ? 0.0005 : 1
    if (qty < minQty) {
      setCart((prev) => prev.filter((l) => l.sku.lineKey !== lineKey))
      setSelectedListLineKey((prev) => (prev === lineKey ? null : prev))
      setLastScannedSku((prev) => (prev?.lineKey === lineKey ? null : prev))
      setPriceFixSku((prev) => (prev?.lineKey === lineKey ? null : prev))
      releaseScanFocus()
      return
    }
    setCart((prev) => {
      const i = prev.findIndex((l) => l.sku.lineKey === lineKey)
      if (i < 0) return prev
      const sku = prev[i].sku
      if (!retailSkuInStock(sku, qty)) {
        alert(t('retailKassaPage.outOfStock'))
        return prev
      }
      const next = [...prev]
      next[i] = { ...next[i], quantity: qty }
      return next
    })
  }

  function clearCart() {
    if (cart.length === 0) return
    playClick()
    setCart([])
    setTicketDiscount(null)
    setSelectedListLineKey(null)
    setLastScannedSku(null)
    setPriceFixSku(null)
    releaseScanFocus()
  }

  function looksLikeBarcodeOnlyQuery(raw: string): boolean {
    const trimmed = raw.trim()
    if (!trimmed) return false
    const digits = trimmed.replace(/\D/g, '')
    return digits.length >= 8 && digits.length === trimmed.replace(/\s/g, '').length
  }

  function finishArticleSearchUi() {
    setScanValue('')
    closeArticleSearchKeyboard()
    focusBarcodeCapture()
  }

  function closeArticleSearchModal() {
    playClick()
    setArticleSearchModalOpen(false)
    setArticleSearchResults([])
    focusBarcodeCapture()
  }

  function showArticleSearchResults(hits: RetailPosSku[]) {
    if (hits.length === 1) {
      const only = hits[0]
      setArticleSearchResults([])
      setArticleSearchModalOpen(false)
      const opensPriceFix = only.price <= 0 && retailSkuInStock(only, 1)
      addToCart(only, 1)
      if (opensPriceFix) {
        setScanValue('')
        setArticleSearchActive(false)
        const el = scanRef.current
        if (el) applyArticleSearchDomInactive(el)
        el?.blur()
        return
      }
      finishArticleSearchUi()
      return
    }
    setArticleSearchResults(hits)
    setArticleSearchModalOpen(true)
    finishArticleSearchUi()
  }

  function refreshLiveSearch(query: string) {
    const q = query.trim()
    if (mode !== 'sales' || q.length < 1) {
      setLiveSearchHits([])
      return
    }
    setLiveSearchHits(filterRetailSkusForLiveSearch(skusRef.current, q))
  }

  function pickLiveArticle(sku: RetailPosSku) {
    playClick()
    setLiveSearchHits([])
    const opensPriceFix = sku.price <= 0 && retailSkuInStock(sku, 1)
    addToCart(sku, 1)
    if (opensPriceFix) {
      setScanValue('')
      setArticleSearchActive(false)
      const el = scanRef.current
      if (el) applyArticleSearchDomInactive(el)
      el?.blur()
      return
    }
    finishArticleSearchUi()
  }

  function pickArticleFromSearchModal(sku: RetailPosSku) {
    playClick()
    addToCart(sku, 1)
    setArticleSearchResults((prev) => {
      const next = prev.filter((s) => s.lineKey !== sku.lineKey)
      if (next.length === 0) {
        queueMicrotask(() => setArticleSearchModalOpen(false))
      }
      return next
    })
  }

  async function runArticleSearch(query: string) {
    const trimmed = query.trim()
    if (!trimmed) return
    if (
      mode === 'sales' &&
      loyaltyEnabled &&
      extractRetailLoyaltyScanCode(trimmed)
    ) {
      setScanValue('')
      void processBarcode(trimmed)
      return
    }
    if (mode !== 'sales') {
      void processBarcode(trimmed)
      return
    }
    if (blockSaleWithoutStaffIfNeeded()) return
    if (stockBusyRef.current) return

    stockBusyRef.current = true
    setStockBusy(true)
    try {
      let list = skusRef.current
      if (list.length === 0) {
        list = await fetchRetailPosSkus(tenant)
        setSkus(list)
        skusRef.current = list
      }

      let hits = searchRetailSkus(list, trimmed)
      if (hits.length === 0 && looksLikeBarcodeOnlyQuery(trimmed)) {
        const imported = await resolveOrImportSku(trimmed)
        if (imported) {
          playClick()
          showArticleSearchResults([imported])
          return
        }
      }

      if (hits.length === 0) {
        alert(t('retailKassaPage.barcodeNotFound'))
        return
      }
      playClick()
      showArticleSearchResults(hits)
    } finally {
      stockBusyRef.current = false
      setStockBusy(false)
    }
  }

  function onScanSubmit(e: React.FormEvent) {
    e.preventDefault()
    void runArticleSearch(scanValue)
  }

  function onBarcodeWedgeKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter' && e.key !== 'Tab' && e.key !== 'NumpadEnter') return
    e.preventDefault()
    const v = e.currentTarget.value
    e.currentTarget.value = ''
    acceptRetailScan(v)
  }

  useEffect(() => {
    const session = createRetailWedgeSession({
      onScan: (code) => acceptRetailScanRef.current(code),
    })
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (articleSearchActiveRef.current) return
      if (retailPriceFixTypingOwnsKeyboard(priceFixOpenRef.current)) return
      const target = e.target
      if (target instanceof HTMLElement && target !== barcodeCaptureRef.current) {
        const typing =
          target instanceof HTMLTextAreaElement ||
          target.isContentEditable ||
          (target instanceof HTMLInputElement &&
            !(
              target.hasAttribute('data-retail-article-search') &&
              target.readOnly &&
              !articleSearchActiveRef.current
            ))
        if (typing) return
      }
      const result = session.pushKeyboardEvent(e)
      if (result === 'ignore') return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      session.dispose()
      window.removeEventListener('keydown', onKey, true)
    }
  }, [])

  function openImportPreview(rows: RetailImportRow[]) {
    if (rows.length === 0) {
      alert(t('retailKassaPage.importEmpty'))
      return
    }
    setImportPreview(rows)
    setImportModalOpen(true)
  }

  async function onImportFileSelected(file: File | undefined, kind: 'csv' |  'excel') {
    if (!file) {
      setImportHighlight(null)
      return
    }
    playClick()
    setImportHighlight(kind)
    try {
      const rows =
        kind === 'csv'
          ? parseRetailCsvText(await file.text())
          : parseRetailExcelBuffer(await file.arrayBuffer())
      openImportPreview(rows)
    } catch {
      setImportHighlight(null)
      alert(t('retailKassaPage.importFailed'))
    }
  }

  async function confirmProductImport() {
    if (importPreview.length === 0 || importBusy) return
    setImportBusy(true)
    try {
      const res = await importRetailProductsBatch(tenant, importPreview)
      if (!res.ok && res.created === 0) {
        alert(t('retailKassaPage.importFailed'))
        return
      }
      alert(
        t('retailKassaPage.importDone')
          .replace('{created}', String(res.created))
          .replace('{skipped}', String(res.skipped)),
      )
      setImportModalOpen(false)
      setImportPreview([])
      setImportHighlight(null)
      await reload({ fresh: true })
      focusBarcodeCapture()
    } finally {
      setImportBusy(false)
    }
  }

  function clearStockActivity() {
    if (stockActivity.length === 0) return
    playClick()
    setStockActivity([])
    setSelectedListLineKey(null)
    setLastScannedSku(null)
    focusBarcodeCapture()
  }

  async function printRetailReceipt(order: KassaLastOrderReceipt, draft?: boolean): Promise<boolean> {
    const result = await printRetailKassaReceipt({
      tenantInfo,
      order,
      labels: receiptLabels,
      locale,
      draft,
    })
    if (result.ok) {
      setThermalPrintBanner(null)
      setPrintAgentFallbackHtml(null)
      return true
    }
    setThermalPrintBanner(
      `${t('kassaApp.printAgentFailedDebugTitle')}\n\n${result.error}\n\n${t('kassaApp.printAgentFailedDebugFooter')}`,
    )
    setPrintAgentFallbackHtml(result.fallbackHtml)
    return false
  }

  async function printDraftBonFromCart() {
    if (cart.length === 0 || draftBonPrinting) return
    playClick()
    setDraftBonPrinting(true)
    try {
      const draftOrder = buildRetailLastOrderReceipt(
        cartForPrice,
        'CARD',
        0,
        tenantInfo?.btw_percentage ?? 21,
        undefined,
        undefined,
        null,
        salePrice,
      )
      await printRetailReceipt(draftOrder, true)
    } finally {
      setDraftBonPrinting(false)
      focusBarcodeCapture()
    }
  }

  function syncSoldStockInBackground(lines: RetailCartLine[]) {
    const planned = planRetailSaleStockWrites(skusRef.current, lines)
    skusRef.current = planned.catalog
    setSkus(planned.catalog)
    const gen = ++stockSyncGenRef.current
    stockSyncChainRef.current = stockSyncChainRef.current
      .then(async () => {
        let ok = true
        for (const write of planned.writes) {
          const wrote = await commitRetailStockQty(tenant, write.sku, write.nextQty)
          if (!wrote) ok = false
        }
        if (ok) {
          void authFetch('/api/retail/backoffice', {
            method: 'POST',
            body: JSON.stringify({
              op: 'stock.record',
              tenantSlug: tenant,
              lines: planned.writes.map((write) => ({
                productId: write.sku.productId,
                variantId: write.sku.variantId,
                skuName: write.sku.name,
                reason: 'sale',
                delta: write.delta,
                quantityAfter: write.nextQty,
                quantityBefore: write.nextQty - write.delta,
                lowStockThreshold: write.sku.low_stock_threshold,
              })),
            }),
          }).catch(() => undefined)
        }
        if (!ok || gen !== stockSyncGenRef.current) return
        try {
          const list = await fetchRetailPosSkus(tenant, { fresh: true })
          if (gen !== stockSyncGenRef.current) return
          setSkus(list)
          skusRef.current = list
        } catch (err) {
          console.warn('[retail-kassa] catalogus na verkoop', err)
        }
      })
      .catch((err) => {
        console.warn('[retail-kassa] voorraad na verkoop', err)
      })
  }

  async function completePayment(
    method: KassaPaymentMethod,
    splitAmounts?: { cash: number; card: number },
  ) {
    if (cart.length === 0 || paying || payLockRef.current) return
    if (blockSaleWithoutStaffIfNeeded()) return
    const linesSnapshot = cartForPrice.map((line) => ({ ...line, sku: { ...line.sku } }))
    const checkoutSig = retailCheckoutCartSignature(linesSnapshot)
    if (retailCheckoutCartSigRef.current !== checkoutSig || !retailCheckoutClientUuidRef.current) {
      retailCheckoutCartSigRef.current = checkoutSig
      retailCheckoutClientUuidRef.current =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${tenant}-${Date.now()}`
    }
    const checkoutClientUuid = retailCheckoutClientUuidRef.current
    const discountEuro =
      loyaltyRedeemPoints > 0
        ? computeRetailLoyaltyRedeemEuroDiscount(
            loyaltyRedeemPoints,
            loyaltySettings.redeem_points_per_euro,
          )
        : 0
    const orderTotal = payTotal
    const loyaltyMemberId =
      loyaltyEnabled && linkedLoyaltyMember ? linkedLoyaltyMember.id : undefined
    const loyaltyMemberSnapshot = linkedLoyaltyMember
    const saleCustomerEmail = linkedLoyaltyMember?.email?.trim().toLowerCase() || null
    const redeemPointsForSale =
      loyaltyMemberId && loyaltyRedeemPoints > 0 ? loyaltyRedeemPoints : 0
    payLockRef.current = true
    setPaying(true)
    let paid = false
    try {
      let invoiceNumber: string | null = null
      if (wantInvoice) {
        const invRes = await authFetch('/api/retail/backoffice', {
          method: 'POST',
          body: JSON.stringify({ op: 'invoice.next', tenantSlug: tenant }),
        })
        const inv = (await invRes.json()) as { ok?: boolean; number?: string }
        if (inv.ok && inv.number) invoiceNumber = inv.number
      }
      const res = await completeRetailSale(tenant, linesSnapshot, method, splitAmounts, {
        loyaltyMemberId,
        loyaltyDiscountEuro: discountEuro,
        loyaltyRedeemPoints: redeemPointsForSale,
        kassaStaffId: activeKassaStaff?.id ?? null,
        storeCreditId: linkedStoreCredit?.id ?? null,
        storeCreditEuro: storeCreditEuro > 0 ? storeCreditEuro : undefined,
        giftCardId: linkedGiftCard?.id ?? null,
        giftCardEuro: linkedGiftCard?.remaining_amount,
        customerPercent,
        ticketDiscount,
        tenantVatRate: tenantInfo?.btw_percentage ?? 21,
        invoiceNumber,
        kassaClientUuid: checkoutClientUuid,
      })
      setShowPaymentModal(false)
      setShowSplitModal(false)
      setKlantschermBankPayPending(null)
      setCustomerDisplayShowQr(false)
      if (!res.ok) {
        if (res.error === 'checkout_cart_changed') {
          resetRetailCheckoutAttempt()
        }
        const payErr = res.error || ''
        const tegoedErr =
          payErr === 'store_credit_redeem_failed' ||
          payErr === 'insufficient_balance' ||
          payErr === 'not_found' ||
          payErr === 'depleted' ||
          payErr === 'void'
        alert(tegoedErr ? storeCreditErrorText(payErr) : t('retailKassaPage.payError'))
        return
      }
      const orderNumber = res.orderNumber ?? 0

      const receipt = buildRetailLastOrderReceipt(
        linesSnapshot,
        method,
        orderNumber,
        tenantInfo?.btw_percentage ?? 21,
        splitAmounts,
        undefined,
        activeKassaStaff?.name ?? null,
        res.priced,
      )
      if (loyaltyMemberSnapshot) {
        const memberLabel =
          loyaltyMemberSnapshot.display_name?.trim() ||
          loyaltyMemberSnapshot.customer_name?.trim() ||
          loyaltyMemberSnapshot.card_code
        receipt.retailLoyalty = {
          memberLabel,
          pointsEarned: 0,
          pointsRedeemed: redeemPointsForSale,
          pointsBalance: loyaltyMemberSnapshot.points_balance,
        }
      }
      if (wantInvoice) {
        const customerInvoice = retailCustomerInvoiceFromLoyaltyMember(loyaltyMemberSnapshot) || {
          name:
            loyaltyMemberSnapshot?.customer_name?.trim() ||
            loyaltyMemberSnapshot?.display_name?.trim() ||
            'Factuur',
          vatNumber: loyaltyMemberSnapshot?.customer_btw_number?.trim() || '',
        }
        receipt.retailCustomerInvoice = customerInvoice
        if (invoiceNumber) receipt.checkoutReference = invoiceNumber
      }
      setLastOrderReceipt(receipt)
      setLastSaleCustomerEmail(saleCustomerEmail && saleCustomerEmail.includes('@') ? saleCustomerEmail : null)
      setLoyaltyRedeemPoints(0)
      setLinkedLoyaltyMember(null)
      setLinkedStoreCredit(null)
      setLinkedGiftCard(null)
      setTicketDiscount(null)
      setWantInvoice(false)
      setCart([])
      resetRetailCheckoutAttempt()
      paid = true
      if (klantschermEnabled) showKlantschermThankYou(orderTotal)
      setSelectedListLineKey(null)
      setLastScannedSku(null)
      setShowSuccessModal(true)
      focusBarcodeCapture()
      syncSoldStockInBackground(linesSnapshot)

      if (loyaltyMemberId && loyaltyMemberSnapshot && orderNumber > 0) {
        const memberLabel =
          loyaltyMemberSnapshot.display_name?.trim() ||
          loyaltyMemberSnapshot.customer_name?.trim() ||
          loyaltyMemberSnapshot.card_code
        void (async () => {
          try {
            const settleRes = await authFetch('/api/retail/loyalty/settle', {
              method: 'POST',
              body: JSON.stringify({
                tenantSlug: tenant,
                memberId: loyaltyMemberId,
                orderTotal,
                orderNumber,
                redeemPoints: redeemPointsForSale > 0 ? redeemPointsForSale : undefined,
              }),
            })
            const settleJson = (await settleRes.json()) as {
              ok?: boolean
              balance?: number
              earned?: number
              redeemed?: number
            }
            if (!settleJson.ok || settleJson.balance == null) return
            setLastOrderReceipt((prev) => {
              if (!prev || prev.orderNumber !== orderNumber) return prev
              return {
                ...prev,
                retailLoyalty: {
                  memberLabel,
                  pointsEarned: settleJson.earned ?? 0,
                  pointsRedeemed: settleJson.redeemed ?? 0,
                  pointsBalance: settleJson.balance as number,
                },
              }
            })
          } catch {
            /* bon blijft op de stand van vóór de punten */
          }
        })()
      }
    } finally {
      if (!paid) payLockRef.current = false
      setPaying(false)
    }
  }

  const performLogout = () => {
    applyOwnerOnlyLogoutCleanup(tenant)
    setTerminalLogout({ kind: 'staff', tenantSlug: tenant })
    broadcastTenantOwnerLogout({ scope: 'owner', tenantSlug: tenant, landing: 'tenant-login'})
    const origin = window.location.origin
    const next = buildShopInternalReturnPath(tenant, window.location.pathname, window.location.search)
    const loginUrl = `${origin}/login?next=${encodeURIComponent(next)}`
    attemptCloseThenOrNavigate(() => {
      window.location.replace(appendKassaCloseTipToAbsoluteLoginUrl(loginUrl))
    })
  }

  if (!soundActivated) {
    return <KassaSoundActivationScreen ui={ui} onActivate={activateSound} />
  }

  return (
    <div
      className="relative flex min-h-0 flex-col overflow-hidden h-[100svh] max-h-[100svh] supports-[height:100dvh]:h-[100dvh] supports-[height:100dvh]:max-h-[100dvh]"
      data-testid="retail-kassa-app"
      data-kassa-layout={kassaLayout}
    >
      <LogoutSoftwareConfirmModal
        open={logoutSoftwareConfirmOpen}
        kassaSpeelsChrome={kassaUiLayoutUsesPosLuxury(kassaLayout)}
        onCancel={() => setLogoutSoftwareConfirmOpen(false)}
        onConfirm={() => {
          setLogoutSoftwareConfirmOpen(false)
          performLogout()
        }}
      />

      {loyaltyRedeemModalOpen && linkedLoyaltyMember ? (
        <div className="fixed inset-0 z-[136] flex items-center justify-center bg-black/70 p-4">
          <div
            className={`w-full max-w-md space-y-4 p-6 sm:max-w-lg ${KASSA_POS_BTN_SHAPE} ${kassaPlateBgClass} border ${KASSA_POS_RULE_BLACK}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="retail-loyalty-redeem-title"
          >
            <p id="retail-loyalty-redeem-title" className="text-xl font-bold text-white">
              {t('retailKassaPage.loyaltyRedeemModalTitle')}
            </p>
            <p className="text-sm leading-snug text-white/75">
              {t('retailKassaPage.loyaltyRedeemModalHint')
                .replace('{max}', String(
                  maxRetailLoyaltyRedeemPoints(
                    linkedLoyaltyMember.points_balance,
                    cartTotal,
                    loyaltySettings.redeem_points_per_euro,
                  ),
                ))
                .replace(
                  '{euro}',
                  computeRetailLoyaltyRedeemEuroDiscount(
                    maxRetailLoyaltyRedeemPoints(
                      linkedLoyaltyMember.points_balance,
                      cartTotal,
                      loyaltySettings.redeem_points_per_euro,
                    ),
                    loyaltySettings.redeem_points_per_euro,
                  ).toFixed(2),
                )}
            </p>
            <label className="block space-y-1.5">
              <span className="text-sm font-semibold text-white/90">
                {t('retailKassaPage.loyaltyRedeemPointsLabel')}
              </span>
              <input
                type="text"
                inputMode="none"
                autoComplete="off"
                value={loyaltyRedeemDraft}
                onChange={(e) => setLoyaltyRedeemDraft(e.target.value.replace(/\D/g, ''))}
                className={`w-full px-4 py-4 text-center font-mono text-xl tabular-nums tracking-wide text-[#f0f0f0] placeholder:text-white/45 focus:outline-none ${KASSA_POS_FIELD}`}
              />
            </label>
            <p className="text-center text-sm text-emerald-300">
              {t('retailKassaPage.loyaltyRedeemPreview')
                .replace(
                  '{euro}',
                  computeRetailLoyaltyRedeemEuroDiscount(
                    Math.min(
                      parseInt(loyaltyRedeemDraft.replace(/\D/g, '') || '0', 10) || 0,
                      maxRetailLoyaltyRedeemPoints(
                        linkedLoyaltyMember.points_balance,
                        cartTotal,
                        loyaltySettings.redeem_points_per_euro,
                      ),
                    ),
                    loyaltySettings.redeem_points_per_euro,
                  ).toFixed(2),
                )}
            </p>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setLoyaltyRedeemModalOpen(false)
                  focusBarcodeCapture()
                }}
                className={`flex-1 py-3 font-bold ${kassaLayoutChromeBtnClass(kassaLayout, false)}`}
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={() => applyLoyaltyRedeemModal()}
                className={`flex-1 py-3 font-bold ${kassaLayoutChromeBtnClass(kassaLayout, true)}`}
              >
                {t('retailKassaPage.loyaltyRedeemModalConfirm')}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {(['diepvries', 'snacks_diepvries'] as const).map((packNav) => (
        <RetailPackNavPickDialog
          key={packNav}
          packNav={packNav}
          open={kassaNavOpen === packNav}
          skus={skus}
          btnClass={kassaLayoutChromeBtnClass(kassaLayout, false)}
          labels={{
            title: t(
              packNav === 'snacks_diepvries'
                ? 'retailKassaPage.snacksDiepvriesDialogTitle'
                : 'retailKassaPage.diepvriesDialogTitle',
            ),
            empty: t(
              packNav === 'snacks_diepvries'
                ? 'retailKassaPage.snacksDiepvriesDialogEmpty'
                : 'retailKassaPage.diepvriesDialogEmpty',
            ),
            pricePack: t('retailKassaPage.diepvriesPricePack'),
          }}
          onClose={() => setKassaNavOpen(null)}
          onPick={(sku) => {
            addToCart(sku, 1)
            setKassaNavOpen(null)
          }}
        />
      ))}
      {(['groente', 'vis'] as const).map((nav) => (
        <RetailFruitWeightDialog
          key={nav}
          open={kassaNavOpen === nav}
          kgNav={nav}
          skus={skus}
          btnClass={kassaLayoutChromeBtnClass(kassaLayout, false)}
          labels={{
            title: t(
              nav === 'vis'
                ? 'retailKassaPage.visDialogTitle'
                : 'retailKassaPage.groenteDialogTitle',
            ),
            empty: t(
              nav === 'vis'
                ? 'retailKassaPage.visDialogEmpty'
                : 'retailKassaPage.groenteDialogEmpty',
            ),
            weightLabel: t('retailKassaPage.fruitWeightLabel'),
            add: t('retailKassaPage.fruitAddToCart'),
            back: t('common.back'),
            invalidWeight: t('retailKassaPage.fruitWeightInvalid'),
            perKg: t('retailKassaPage.fruitPerKg'),
          }}
          onClose={() => setKassaNavOpen(null)}
          onAdd={(sku, kg) => addFruitKgToCart(sku, kg)}
        />
      ))}

      {priceFixSku ? (
        <RetailPriceFixDialog
          key={priceFixSku.lineKey}
          sku={priceFixSku}
          suggestedName={priceFixSuggestedName}
          saving={priceFixSaving}
          kassaLayout={kassaLayout}
          nameInputRef={priceFixNameInputRef}
          priceInputRef={priceFixInputRef}
          nameMirrorRef={priceFixNameRef}
          onCancel={cancelPriceFix}
          onSave={(name, priceRaw) => void savePriceFix(name, priceRaw)}
        />
      ) : null}

      <KassaStaffClockModal
        open={staffClockOpen}
        listLoading={staffClockListLoading}
        staffList={staffClockList}
        busy={staffClockBusy}
        pinModal={staffClockPinModal}
        pinInput={staffClockPinInput}
        pinError={staffClockPinError}
        onClose={() => {
          playClick()
          staffClockPinReqGen.current += 1
          setStaffClockBusy(false)
          setStaffClockOpen(false)
          setStaffClockPinModal(null)
          setStaffClockPinInput('')
          setStaffClockPinError(null)
        }}
        onPinInputChange={setStaffClockPinInput}
        onStartClockIn={(s) => {
          playClick()
          setStaffClockPinModal({ staffId: s.id, staffName: s.name, action: 'in'})
          setStaffClockPinInput('')
          setStaffClockPinError(null)
        }}
        onStartClockOut={(s) => {
          playClick()
          setStaffClockPinModal({ staffId: s.id, staffName: s.name, action: 'out'})
          setStaffClockPinInput('')
          setStaffClockPinError(null)
        }}
        onSales={(s) => startStaffSales(s)}
        onPinCancel={() => {
          playClick()
          staffClockPinReqGen.current += 1
          setStaffClockBusy(false)
          setStaffClockPinModal(null)
          setStaffClockPinInput('')
          setStaffClockPinError(null)
        }}
        onPinConfirm={() => void submitStaffClockPin()}
      />

      <KassaPaymentModal
        open={showPaymentModal}
        total={payTotal}
        options={paymentMethodOptions}
        payBusy={paying}
        onClose={() => {
          if (paying) return
          setCustomerDisplayShowQr(false)
          setShowPaymentModal(false)
        }}
        onPay={(method) => {
          if (payLockRef.current) return
          if (method === 'CASH') {
            setCustomerDisplayShowQr(false)
          } else if (klantschermEnabled) {
            ensureKlantschermPopupOpen(tenant, { retailLightPulse: true, forceOpen: true })
            setCustomerDisplayShowQr(true)
          }
          if (
            klantschermEnabled &&
            (method === 'CARD' || method === 'BANCONTACT')
          ) {
            ensureKlantschermPopupOpen(tenant, { retailLightPulse: true, forceOpen: true })
            setKlantschermBankPayPending({ kind: 'single', method })
            setShowPaymentModal(false)
            return
          }
          void completePayment(method)
        }}
        onOpenSplit={() => {
          if (payLockRef.current) return
          setSplitCash(0)
          setSplitCard(payTotal)
          if (klantschermEnabled) {
            ensureKlantschermPopupOpen(tenant, { retailLightPulse: true, forceOpen: true })
            setCustomerDisplayShowQr(payTotal > 0)
          }
          setShowSplitModal(true)
          setShowPaymentModal(false)
        }}
        appearance={appearanceDark ? 'dark': 'light'}
      />

      <KassaKlantschermQrResultModal
        open={klantschermQrPayAlert != null}
        status={klantschermQrPayAlert}
        onClose={() => setKlantschermQrPayAlert(null)}
        appearance={appearanceDark ? 'dark' : 'light'}
      />

      <KassaKlantschermBankPayWaitModal
        open={klantschermBankPayPending != null}
        appearance={appearanceDark ? 'dark' : 'light'}
        onCancel={() => {
          const wasSplit = klantschermBankPayPending?.kind === 'split'
          setKlantschermBankPayPending(null)
          setCustomerDisplayShowQr(false)
          if (wasSplit) setShowSplitModal(true)
          else setShowPaymentModal(true)
        }}
        onConfirm={() => {
          const pending = klantschermBankPayPending
          if (!pending || payLockRef.current) return
          flushSync(() => {
            setKlantschermBankPayPending(null)
            setCustomerDisplayShowQr(false)
          })
          if (pending.kind === 'split') {
            void completePayment('SPLIT', { cash: pending.cash, card: pending.card })
          } else {
            void completePayment(pending.method)
          }
        }}
      />

      <KassaSplitPaymentModal
        open={showSplitModal}
        total={payTotal}
        splitCash={splitCash}
        splitCard={splitCard}
        setSplitCash={setSplitCash}
        setSplitCard={setSplitCard}
        payBusy={paying}
        onCloseBack={() => {
          if (paying) return
          setCustomerDisplayShowQr(false)
          setShowSplitModal(false)
          setShowPaymentModal(true)
        }}
        onConfirm={() => {
          if (payLockRef.current) return
          if (klantschermEnabled && splitCard > 0) {
            setCustomerDisplayShowQr(true)
            setKlantschermBankPayPending({
              kind: 'split',
              cash: splitCash,
              card: splitCard,
            })
            setShowSplitModal(false)
            return
          }
          void completePayment('SPLIT', { cash: splitCash, card: splitCard })
        }}
        appearance={appearanceDark ? 'dark': 'light'}
      />

      {lastOrderReceipt ? (
        <KassaSuccessReceiptModal
          open={showSuccessModal}
          order={lastOrderReceipt}
          tenantInfo={tenantInfo}
          locale={locale}
          receiptVariant="retail"
          retailReceiptLabels={receiptLabels}
          footerActions="print-email-close"
          emailDisabled={!lastSaleCustomerEmail}
          emailDisabledHint={t('retailKassaPage.receiptEmailNoCustomer')}
          onClose={() => setShowSuccessModal(false)}
          printDisabled={successReceiptPrintBusy}
          onPrint={async () => {
            if (!lastOrderReceipt) return
            setShowSuccessModal(false)
            try {
              setSuccessReceiptPrintBusy(true)
              const ok = await printRetailReceipt(lastOrderReceipt)
              if (ok) focusBarcodeCapture()
            } finally {
              setSuccessReceiptPrintBusy(false)
            }
          }}
          onEmail={async () => {
            if (!lastSaleCustomerEmail || !lastOrderReceipt) return
            const res = await authFetch('/api/retail/kassa/receipt-email', {
              method: 'POST',
              body: JSON.stringify({
                tenantSlug: tenant,
                toEmail: lastSaleCustomerEmail,
                locale,
                order: {
                  ...lastOrderReceipt,
                  createdAt: lastOrderReceipt.createdAt.toISOString(),
                },
              }),
            })
            const json = (await res.json()) as { ok?: boolean; error?: string }
            if (!json.ok) {
              if (json.error === 'smtp_not_configured') {
                alert(t('retailLoyalty.emailNotConfigured'))
              } else {
                alert(t('retailKassaPage.receiptEmailFailed'))
              }
              return
            }
            setShowSuccessModal(false)
            focusBarcodeCapture()
          }}
        />
      ) : null}

      {printAgentFallbackHtml !== null && (
        <div
          className="fixed inset-0 z-[220] flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className={`w-full max-w-md space-y-3 p-5 ${KASSA_POS_BTN_SHAPE} ${kassaPlateBgClass} border ${KASSA_POS_RULE_BLACK}`}
          >
            <p className="text-sm font-semibold text-white">{t('kassaApp.printAgentFallbackModalTitle')}</p>
            <p className="text-xs text-white/75">{t('kassaApp.printAgentFallbackModalBody')}</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className={`w-full py-2.5 sm:w-auto ${kassaLayoutChromeBtnClass(kassaLayout, false)}`}
                onClick={() => setPrintAgentFallbackHtml(null)}
              >
                {t('kassaApp.printAgentFallbackModalClose')}
              </button>
              <button
                type="button"
                disabled={!printAgentFallbackHtml || isAndroidTabletPrintClient()}
                className={`w-full py-2.5 sm:w-auto ${kassaLayoutChromeBtnClass(kassaLayout, true)} disabled:opacity-50`}
                onClick={() => {
                  const h = printAgentFallbackHtml
                  setPrintAgentFallbackHtml(null)
                  setThermalPrintBanner(null)
                  if (h) tryBrowserPrintFallback(h)
                }}
              >
                {t('kassaApp.printAgentFallbackModalContinue')}
              </button>
            </div>
          </div>
        </div>
      )}

      {customerListOpen ? (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/70 p-4">
          <div
            className={`flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden ${KASSA_POS_BTN_SHAPE} ${kassaPlateBgClass} border ${KASSA_POS_RULE_BLACK}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="retail-customer-list-title"
            data-osk-next="true"
            data-osk-scroll
          >
            <div className="flex shrink-0 items-start justify-between gap-2 border-b border-white/10 px-4 py-3">
              <p id="retail-customer-list-title" className="text-lg font-bold text-white">
                {t('retailKassaPage.customersTitle')}
              </p>
              <button
                type="button"
                className={`shrink-0 px-3 py-2 text-sm font-bold ${kassaLayoutChromeBtnClass(kassaLayout, false)}`}
                onClick={() => {
                  playClick()
                  setCustomerListOpen(false)
                  setCustomerEdit(null)
                }}
              >
                {t('common.close')}
              </button>
            </div>
            <form
              className="shrink-0 px-4 py-3"
              onSubmit={(e) => e.preventDefault()}
            >
              <input
                type="text"
                value={customerQuery}
                {...customerOskField}
                onChange={(e) => setCustomerQuery(e.target.value)}
                placeholder={t('retailKassaPage.customersSearch')}
                className={`min-h-[2.6rem] w-full rounded-full px-5 py-2 text-base text-[#f0f0f0] caret-white placeholder:text-white/45 focus:outline-none ${KASSA_POS_FIELD}`}
              />
            </form>
            <div
              className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-3 pb-3"
              style={{
                paddingBottom:
                  azertyOsk?.visible && azertyOsk.heightPx > 0
                    ? azertyOsk.heightPx + 16
                    : undefined,
              }}
            >
              {customerEdit ? (
                <form
                  data-vysion-light-form
                  className="mb-3 rounded-xl bg-white p-3"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void saveCustomerEdit()
                  }}
                >
                  <p className="mb-2 text-base font-bold text-black">
                    {t('retailKassaPage.customersEditTitle')}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={customerEdit.firstName}
                      {...customerOskField}
                      onChange={(e) =>
                        setCustomerEdit((draft) =>
                          draft ? { ...draft, firstName: e.target.value } : draft,
                        )
                      }
                      placeholder={t('retailLoyalty.fieldFirstName')}
                      className="rounded-lg border border-black/15 px-3 py-2 text-sm text-black"
                    />
                    <input
                      type="text"
                      value={customerEdit.lastName}
                      {...customerOskField}
                      onChange={(e) =>
                        setCustomerEdit((draft) =>
                          draft ? { ...draft, lastName: e.target.value } : draft,
                        )
                      }
                      placeholder={t('retailLoyalty.fieldLastName')}
                      className="rounded-lg border border-black/15 px-3 py-2 text-sm text-black"
                    />
                    <input
                      type="text"
                      value={customerEdit.street}
                      {...customerOskField}
                      onChange={(e) =>
                        setCustomerEdit((draft) =>
                          draft ? { ...draft, street: e.target.value } : draft,
                        )
                      }
                      placeholder={t('retailLoyalty.fieldStreet')}
                      className="rounded-lg border border-black/15 px-3 py-2 text-sm text-black sm:col-span-2"
                    />
                    <input
                      type="text"
                      value={customerEdit.postalCode}
                      {...customerOskField}
                      onChange={(e) =>
                        setCustomerEdit((draft) =>
                          draft ? { ...draft, postalCode: e.target.value } : draft,
                        )
                      }
                      placeholder={t('retailLoyalty.fieldPostalCode')}
                      className="rounded-lg border border-black/15 px-3 py-2 text-sm text-black"
                    />
                    <input
                      type="text"
                      value={customerEdit.city}
                      {...customerOskField}
                      onChange={(e) =>
                        setCustomerEdit((draft) => (draft ? { ...draft, city: e.target.value } : draft))
                      }
                      placeholder={t('retailLoyalty.fieldCity')}
                      className="rounded-lg border border-black/15 px-3 py-2 text-sm text-black"
                    />
                    <input
                      type="text"
                      value={customerEdit.btwNumber}
                      {...customerOskField}
                      onChange={(e) =>
                        setCustomerEdit((draft) =>
                          draft ? { ...draft, btwNumber: e.target.value } : draft,
                        )
                      }
                      placeholder={t('retailLoyalty.fieldBtwNumber')}
                      className="rounded-lg border border-black/15 px-3 py-2 text-sm text-black sm:col-span-2"
                    />
                    <input
                      type="tel"
                      value={customerEdit.phone}
                      {...customerOskField}
                      onChange={(e) =>
                        setCustomerEdit((draft) =>
                          draft ? { ...draft, phone: e.target.value } : draft,
                        )
                      }
                      placeholder={t('retailLoyalty.fieldPhone')}
                      className="rounded-lg border border-black/15 px-3 py-2 text-sm text-black"
                    />
                    <input
                      type="email"
                      value={customerEdit.email}
                      {...customerOskField}
                      onChange={(e) =>
                        setCustomerEdit((draft) =>
                          draft ? { ...draft, email: e.target.value } : draft,
                        )
                      }
                      placeholder={t('retailLoyalty.fieldEmail')}
                      className="rounded-lg border border-black/15 px-3 py-2 text-sm text-black"
                    />
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="submit"
                      disabled={customerEditSaving}
                      className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white touch-manipulation disabled:opacity-50"
                    >
                      {customerEditSaving
                        ? t('retailKassaPage.customersSaving')
                        : t('retailKassaPage.customersSave')}
                    </button>
                    <button
                      type="button"
                      className="rounded-lg bg-neutral-200 px-4 py-2.5 text-sm font-bold text-black touch-manipulation"
                      onClick={() => {
                        playClick()
                        setCustomerEdit(null)
                      }}
                    >
                      {t('common.close')}
                    </button>
                  </div>
                </form>
              ) : null}
              {customerListLoading ? (
                <p className="px-2 py-6 text-sm text-white/70">{t('retailKassaPage.customersLoading')}</p>
              ) : visibleCardHolders.length === 0 ? (
                <p className="px-2 py-6 text-sm text-white/70">{t('retailKassaPage.customersEmpty')}</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {visibleCardHolders.map((member) => {
                    const place = [member.customer_address, member.customer_postal_code, member.customer_city]
                      .filter((part) => part && part.trim())
                      .join(', ')
                    return (
                      <div
                        key={member.id}
                        className="flex items-stretch gap-2 rounded-xl bg-white px-3 py-3"
                      >
                        <button
                          type="button"
                          className="min-w-0 flex-1 text-left touch-manipulation"
                          onClick={() => pickCardHolder(member)}
                        >
                          <span className="block truncate text-base font-semibold text-black">
                            {cardHolderLabel(member)}
                          </span>
                          {place ? (
                            <span className="mt-0.5 block truncate text-sm text-black/70">{place}</span>
                          ) : null}
                          <span className="mt-0.5 block truncate text-xs text-black/55">
                            {[
                              member.customer_btw_number
                                ? t('retailKassaPage.customersVat').replace('{vat}', member.customer_btw_number)
                                : null,
                              member.phone,
                              t('retailKassaPage.customersPoints').replace(
                                '{points}',
                                String(member.points_balance),
                              ),
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </button>
                        <div className="flex shrink-0 flex-col justify-center gap-2">
                          <button
                            type="button"
                            className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-bold text-white touch-manipulation"
                            onClick={() => openCustomerEdit(member)}
                          >
                            {t('retailKassaPage.customersEdit')}
                          </button>
                          <button
                            type="button"
                            disabled={customerDeletingId === member.id}
                            className="rounded-lg bg-red-600 px-3 py-2 text-sm font-bold text-white touch-manipulation disabled:opacity-50"
                            onClick={() => void deleteCardHolder(member)}
                          >
                            {t('retailKassaPage.customersDelete')}
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {articleSearchModalOpen && articleSearchResults.length > 0 ? (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/70 p-4">
          <div
            className={`flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden ${KASSA_POS_BTN_SHAPE} ${kassaPlateBgClass} border ${KASSA_POS_RULE_BLACK}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="retail-article-search-modal-title"
          >
            <div className="flex shrink-0 items-start justify-between gap-2 border-b border-white/10 px-4 py-3">
              <div className="min-w-0">
                <p id="retail-article-search-modal-title" className="text-lg font-bold text-white">
                  {t('retailKassaPage.searchMultipleTitle')}
                </p>
                <p className="text-sm text-white/70">{t('retailKassaPage.searchMultipleHint')}</p>
              </div>
              <button
                type="button"
                className={`shrink-0 px-3 py-2 text-sm font-bold ${kassaLayoutChromeBtnClass(kassaLayout, false)}`}
                onClick={closeArticleSearchModal}
              >
                {t('common.close')}
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-x-auto overflow-y-auto overscroll-y-contain p-2 sm:p-3">
              <div className="flex min-w-[42rem] flex-col gap-2">
                {articleSearchResults.map((sku) => (
                  <div key={sku.lineKey}>
                    {renderScanBarRow(sku.lineKey, sku, {
                      onSelect: () => pickArticleFromSearchModal(sku),
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {importModalOpen ? (
        <div className="fixed inset-0 z-[125] flex items-center justify-center bg-black/70 p-4">
          <div
            className={`flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden ${KASSA_POS_BTN_SHAPE} ${kassaPlateBgClass} border ${KASSA_POS_RULE_BLACK}`}
          >
            <div className="border-b border-white/10 px-4 py-3">
              <p className="text-lg font-bold text-white">{t('retailKassaPage.importTitle')}</p>
              <p className="text-sm text-white/70">
                {t('retailKassaPage.importPreview').replace('{count}', String(importPreview.length))}
              </p>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2 text-xs text-white/85">
              <table className="w-full">
                <thead>
                  <tr className="text-left text-white/50">
                    <th className="py-1 pr-2">{t('retailKassaPage.barcodeCol')}</th>
                    <th className="py-1 pr-2">{t('retailKassaPage.nameCol')}</th>
                    <th className="py-1">{t('retailKassaPage.price')}</th>
                  </tr>
                </thead>
                <tbody>
                  {importPreview.slice(0, 12).map((row, i) => (
                    <tr key={`${row.barcode}-${i}`} className="border-t border-white/10">
                      <td className="py-1 pr-2 font-mono tabular-nums">{row.barcode}</td>
                      <td className="py-1 pr-2">{row.name}</td>
                      <td className="py-1 tabular-nums">€{row.price.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {importPreview.length > 12 ? (
                <p className="mt-2 text-white/50">+{importPreview.length - 12} …</p>
              ) : null}
            </div>
            <div className="flex gap-2 border-t border-white/10 p-4">
              <button
                type="button"
                disabled={importBusy}
                onClick={() => {
                  setImportModalOpen(false)
                  setImportPreview([])
                  setImportHighlight(null)
                }}
                className={`flex-1 py-2.5 ${kassaLayoutChromeBtnClass(kassaLayout, false)}`}
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={importBusy}
                onClick={() => void confirmProductImport()}
                className={`flex-1 py-2.5 font-bold ${kassaLayoutChromeBtnClass(kassaLayout, true)}`}
              >
                {importBusy ? t('retailKassaPage.importBusy') : t('retailKassaPage.importConfirm')}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {thermalPrintBanner ? (
        <div className="fixed inset-x-0 top-0 z-[210] bg-red-900/95 px-4 py-3 text-center text-xs text-white whitespace-pre-line">
          {thermalPrintBanner}
          <button
            type="button"
            className="ml-3 underline"
            onClick={() => setThermalPrintBanner(null)}
          >
            {t('common.close')}
          </button>
        </div>
      ) : null}

      <div className={`relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden ${ui.shellBg}`}>
        <div
          data-testid="retail-kassa-title-header"
          className={`relative z-30 flex min-h-[56px] w-full min-w-0 shrink-0 flex-nowrap items-center gap-1.5 border-b px-2 py-2 sm:gap-2 sm:px-3 ${KASSA_POS_RULE_BLACK} ${kassaLayoutHeaderBarClass(kassaLayout)}`}
        >
          {hamburgerOpen && (
            <div
              className="fixed inset-0 z-10"
              onClick={() => {
                setHamburgerOpen(false)
                setHamburgerSubOpen(null)
              }}
            />
          )}

          <div className="relative z-20 flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setHamburgerSubOpen(null)
                setHamburgerOpen((open) => !open)
              }}
              className={`flex items-center gap-1.5 px-2 py-1.5 transition-colors sm:gap-2 sm:px-3 ${kassaLayoutChromeBtnClass(kassaLayout, hamburgerOpen)}`}
              title={t('kassaApp.hamburgerMenu')}
              aria-expanded={hamburgerOpen}
            >
              <svg className="h-5 w-5 shrink-0 sm:h-6 sm:w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
              <span className="font-bold text-[11px] leading-tight sm:text-xs">{t('kassaApp.hamburgerMenu')}</span>
            </button>
            <input
              ref={csvImportInputRef}
              type="file"
              accept=".csv,text/csv,text/plain"
              className="hidden"
              onChange={(e) => {
                void onImportFileSelected(e.target.files?.[0], 'csv')
                e.target.value = ''
              }}
            />
            <input
              ref={excelImportInputRef}
              type="file"
              accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              className="hidden"
              onChange={(e) => {
                void onImportFileSelected(e.target.files?.[0], 'excel')
                e.target.value = ''
              }}
            />
            <button
              type="button"
              data-testid="retail-import-csv"
              className={headerFileBtnClass(importHighlight === 'csv')}
              title={t('retailKassaPage.importCsvTitle')}
              onClick={() => csvImportInputRef.current?.click()}
            >
              <span>{t('retailKassaPage.importCsv')}</span>
            </button>
            <button
              type="button"
              data-testid="retail-import-excel"
              className={headerFileBtnClass(importHighlight === 'excel')}
              title={t('retailKassaPage.importExcelTitle')}
              onClick={() => excelImportInputRef.current?.click()}
            >
              <span>{t('retailKassaPage.importExcel')}</span>
            </button>
            {hamburgerOpen && (() => {
              const modules = filteredHamburgerModules
              const activeMod = modules.find((m) => m.rowKey === hamburgerSubOpen)
              return (
                <div className="absolute top-full left-0 mt-1 flex z-30">
                  <div className={`${ui.flyMenuPanel} overflow-y-auto`} style={{ width: 240, maxHeight: '85vh'}}>
                    <div
                      className={`sticky top-0 rounded-t-2xl px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white ${kassaLayoutHamburgerMenuHeaderBg(kassaLayout)}`}
                    >
                      {t('adminLayout.menu')}
                    </div>
                    {modules.map((mod) => (
                      <div key={mod.rowKey} className={`border-b ${ui.flyMenuDivider} last:border-0`}>
                        <button
                          type="button"
                          onClick={() =>
                            setHamburgerSubOpen(hamburgerSubOpen === mod.rowKey ? null : mod.rowKey)
                          }
                          className={`flex w-full items-center justify-between px-4 py-3 transition-colors ${hamburgerSubOpen === mod.rowKey ? ui.flyMenuRowActive : ui.flyMenuRowHover}`}
                        >
                          <span className={`font-semibold text-sm ${ui.flyMenuTextMuted}`}>
                            {mod.labelKey ? t(mod.labelKey) : mod.label}
                          </span>
                          <svg className={`w-4 h-4 ${ui.flyMenuChevron}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                          </svg>
                        </button>
                      </div>
                    ))}
                  </div>
                  {hamburgerOpen && hamburgerSubOpen && activeMod && (
                    <div className={`ml-2 overflow-y-auto self-start ${ui.flyMenuPanel}`} style={{ width: 220, maxHeight: '85vh'}}>
                      <div
                        className={`sticky top-0 rounded-t-2xl px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white ${kassaPlateBgClass}`}
                      >
                        {activeMod.labelKey ? t(activeMod.labelKey) : activeMod.label}
                      </div>
                      {activeMod.items.map((item) => (
                        <Link
                          key={item.id}
                          href={item.href}
                          prefetch={item.href === baseUrl ? false : undefined}
                          onClick={() => {
                            setHamburgerOpen(false)
                            setHamburgerSubOpen(null)
                          }}
                          className={`flex items-center px-4 py-3 ${ui.flyMenuRowHover} border-b ${ui.flyMenuDivider} text-sm ${ui.flyMenuTextMuted} transition-colors`}
                        >
                          <span>{item.labelKey ? t(item.labelKey) : item.label}</span>
                        </Link>
                      ))}
                      {activeMod.rowKey === 'account' && (
                        <AccountMenuSessionBlock
                          tenantSlug={tenant}
                          onClose={() => {
                            setHamburgerOpen(false)
                            setHamburgerSubOpen(null)
                          }}
                        />
                      )}
                    </div>
                  )}
                </div>
              )
            })()}
          </div>

          <div className="flex min-w-0 flex-1 items-center justify-center px-2">
            <span className="truncate text-center text-sm font-bold tracking-tight text-white sm:text-base md:text-lg">
              {businessTitle}
            </span>
          </div>

          {KASSA_UI_APPEARANCE_TOGGLE_ENABLED ? (
            <KassaModePicker
              layout={kassaLayout}
              onSelect={setKassaLayout}
              t={t}
              triggerClassName={`${headerQuickLinkBtnClass} gap-0.5 sm:gap-1`}
              labelClassName={KASSA_HEADER_QUICK_LINK_LABEL}
              panelClassName={`overflow-hidden rounded-xl border shadow-xl ${ui.flyMenuBorder} ${kassaLayoutModePickerPanelBg(kassaLayout)}`}
              rowHoverClassName={ui.langRowHover}
              rowActiveClassName={ui.langRowActive}
              rowInactiveClassName={ui.langRowInactive}
            />
          ) : null}

          <button
            type="button"
            onClick={() => setLogoutSoftwareConfirmOpen(true)}
            title={t('kassaApp.logout')}
            className={`relative z-20 ${headerUtilityBtnClass(true)}`}
          >
            <span className={KASSA_HEADER_QUICK_LINK_LABEL}>{t('kassaApp.logout')}</span>
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden w-full">
          <div
            data-testid="retail-kassa-mode-bar"
            className={`shrink-0 flex gap-2 overflow-x-auto border-b px-3 py-2 sm:gap-2.5 sm:px-4 ${KASSA_POS_RULE_BLACK} ${kassaPlateBgClass} [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
          >
            <button
              type="button"
              data-testid="retail-mode-sales"
              aria-pressed={mode === 'sales'}
              onClick={() => switchMode('sales')}
              className={retailTopNavBtnClass(mode === 'sales')}
            >
              {t('retailKassaPage.modeSales')}
            </button>
            <button
              type="button"
              data-testid="retail-mode-goods-receipt"
              aria-pressed={mode === 'goodsReceipt'}
              onClick={() => switchMode('goodsReceipt')}
              className={retailTopNavBtnClass(mode === 'goodsReceipt')}
            >
              {t('retailKassaPage.modeGoodsReceipt')}
            </button>
            <Link
              href={`${baseUrl}/voorraad`}
              prefetch={false}
              data-testid="retail-nav-voorraad"
              onClick={() => playClick()}
              className={retailTopNavLinkClass}
            >
              {t('adminHamburger.rows.voorraad')}
            </Link>
            <Link
              href={`${baseUrl}/rapporten`}
              prefetch={false}
              data-testid="retail-nav-rapporten"
              onClick={() => playClick()}
              className={retailTopNavLinkClass}
            >
              {t('adminHamburger.rows.rapporten')}
            </Link>
            <button
              type="button"
              data-testid="retail-nav-customers"
              aria-pressed={customerListOpen}
              onClick={() => void openCustomerList()}
              className={retailTopNavBtnClass(customerListOpen)}
            >
              {t('retailKassaPage.customersButton')}
            </button>
            {mode === 'sales'
              ? (['groente', 'vis', 'diepvries', 'snacks_diepvries'] as const).map(
                  (nav) => (
                  <button
                    key={nav}
                    type="button"
                    data-testid={
                      nav === 'vis'
                        ? 'retail-nav-vis'
                        : nav === 'diepvries'
                          ? 'retail-nav-diepvries'
                          : nav === 'snacks_diepvries'
                            ? 'retail-nav-snacks-diepvries'
                            : 'retail-nav-groente'
                    }
                    aria-pressed={kassaNavOpen === nav}
                    onClick={() => {
                      playClick()
                      closeArticleSearchKeyboard()
                      invalidateRetailPosSkuCache(tenant)
                      setKassaNavOpen(nav)
                    }}
                    className={
                      nav === 'diepvries' || nav === 'snacks_diepvries'
                        ? retailDiepvriesTopNavBtnClass(kassaNavOpen === nav)
                        : retailFruitTopNavBtnClass
                    }
                  >
                    {nav === 'diepvries' || nav === 'snacks_diepvries' ? (
                      <span className="inline-flex items-center justify-center gap-1.5">
                        <span>
                          {t(
                            nav === 'diepvries'
                              ? 'retailKassaPage.diepvriesButton'
                              : 'retailKassaPage.snacksDiepvriesButton',
                          )}
                        </span>
                        <RetailFrozenNavSnowIcon />
                      </span>
                    ) : (
                      t(
                        nav === 'vis'
                          ? 'retailKassaPage.visButton'
                          : 'retailKassaPage.groenteButton',
                      )
                    )}
                  </button>
                ),
                )
              : null}
            {showKassaStaffClockButton && clockedInStaff.length > 0 ? (
              <>
                <span
                  className="mx-0.5 hidden h-7 w-px shrink-0 self-center bg-white/30 sm:mx-1 sm:block"
                  aria-hidden
                />
                <div
                  className="flex shrink-0 items-center gap-2"
                  role="group"
                  aria-label={t('staffClock.salesPickTitle')}
                >
                  {clockedInStaff.map((s) => {
                    const active = activeKassaStaff?.id === s.id
                    return (
                      <button
                        key={s.id}
                        type="button"
                        aria-pressed={active}
                        title={
                          active
                            ? t('staffClock.salesActiveBadge').replace('{name}', s.name)
                            : t('staffClock.salesPickStaffButton').replace('{name}', s.name)
                        }
                        onClick={() => selectActiveKassaStaff(s)}
                        className={`${retailTopNavBtnClass(active)} max-w-[9rem] truncate sm:max-w-[10.5rem]`}
                      >
                        <span className="truncate">{s.name}</span>
                      </button>
                    )
                  })}
                </div>
              </>
            ) : null}
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-hidden w-full">
            <div className="flex min-h-0 flex-1 overflow-hidden w-full">
          <div className={`relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${ui.shellBg}`}>
            <input
              ref={barcodeCaptureRef}
              type="text"
              readOnly
              inputMode="none"
              tabIndex={-1}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              aria-hidden
              onKeyDown={onBarcodeWedgeKeyDown}
              onBlur={(e) => {
                if (priceFixSku || articleSearchActiveRef.current) return
                if (e.relatedTarget === scanRef.current) return
                if (stockBusyRef.current) return
                const ae = document.activeElement
                if (ae === scanRef.current) return
                if (ae && ae !== document.body && ae !== barcodeCaptureRef.current) return
                window.setTimeout(() => releaseScanFocus(), 80)
              }}
              className="fixed left-0 top-0 h-px w-px opacity-0 overflow-hidden"
              aria-label={t('retailKassaPage.scanPlaceholder')}
            />
            <div className="relative shrink-0">
            <form
              data-osk-next="true"
              onSubmit={onScanSubmit}
              className={`flex items-center gap-2 border-b px-3 pt-2 pb-2 sm:px-4 ${KASSA_POS_RULE_BLACK}`}
            >
              <input
                ref={scanRef}
                type="text"
                inputMode="none"
                autoComplete="off"
                readOnly={!articleSearchActive}
                data-retail-article-search
                placeholder={t('retailKassaPage.scanPlaceholder')}
                value={scanValue}
                onChange={(e) => {
                  const value = e.target.value
                  setScanValue(value)
                  refreshLiveSearch(value)
                }}
                onFocus={() => {
                  if (!articleSearchActiveRef.current) openArticleSearchKeyboard()
                }}
                onPointerDown={(e) => {
                  if (articleSearchActiveRef.current) return
                  if (e.pointerType !== 'touch') return
                  e.preventDefault()
                  openArticleSearchKeyboard()
                }}
                onBlur={(e) => {
                  if (
                    e.relatedTarget instanceof HTMLElement &&
                    e.relatedTarget.closest('[data-testid="kassa-azerty-osk-close"]')
                  ) {
                    closeArticleSearchKeyboard({ dismissOsk: false })
                    return
                  }
                  window.setTimeout(() => {
                    if (!articleSearchActiveRef.current) return
                    const active = document.activeElement
                    if (active === scanRef.current) return
                    if (azertyOsk?.visible !== true) {
                      closeArticleSearchKeyboard({ dismissOsk: false })
                      return
                    }
                    const form = scanRef.current?.form
                    if (active instanceof HTMLElement && form?.contains(active)) return
                    if (
                      active instanceof HTMLElement &&
                      active.closest('[data-testid="kassa-azerty-osk"]')
                    ) {
                      return
                    }
                    const fellOffField =
                      active == null ||
                      active === document.body ||
                      active === document.documentElement ||
                      active === barcodeCaptureRef.current
                    if (fellOffField) {
                      const el = scanRef.current
                      if (!el) return
                      applyArticleSearchDomActive(el)
                      el.focus({ preventScroll: true })
                      return
                    }
                    closeArticleSearchKeyboard()
                  }, 120)
                }}
                className={`min-h-[2.35rem] min-w-0 flex-1 rounded-full px-5 py-2 text-base text-[#f0f0f0] caret-white placeholder:text-white/45 focus:outline-none sm:min-h-[2.6rem] sm:py-2.5 ${KASSA_POS_FIELD}`}
              />
              <button
                type="submit"
                data-testid="retail-article-search-btn"
                disabled={stockBusy}
                className={`shrink-0 ${retailScanRowActionBtnClass(true)}`}
              >
                {t('retailKassaPage.searchButton')}
              </button>
              <button
                type="button"
                data-testid="retail-add-ok"
                role="status"
                tabIndex={-1}
                aria-hidden={!addOkFlash}
                aria-label={t('retailKassaPage.addOk')}
                className={`pointer-events-none select-none ${
                  addOkFlash
                    ? `${retailTopNavShellClass} ${retailScanRowActionSizeClass} rounded-xl border-2 border-emerald-300/90 bg-emerald-500 font-bold text-white shadow-[0_0_22px_rgba(52,211,153,0.85)] transition-colors duration-150`
                    : `${retailScanRowActionBtnClass(false)} transition-colors duration-300`
                }`}
              >
                {t('retailKassaPage.addOk')}
              </button>
            </form>
            {articleSearchActive && liveSearchHits.length > 0 ? (
              <div
                className="absolute left-3 right-3 top-full z-40 mt-1 max-h-[min(22rem,50vh)] overflow-y-auto overscroll-y-contain rounded-xl border border-black/20 bg-white shadow-2xl"
                data-testid="retail-live-search-list"
              >
                <p className="sticky top-0 border-b border-black/10 bg-white px-3 py-2 text-xs text-black/60">
                  {t('retailKassaPage.searchMultipleHint')}
                </p>
                {liveSearchHits.map((sku) => (
                  <button
                    key={sku.lineKey}
                    type="button"
                    className="flex min-h-12 w-full items-center gap-3 border-b border-black/5 px-3 py-2.5 text-left touch-manipulation last:border-b-0 hover:bg-neutral-100"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pickLiveArticle(sku)}
                  >
                    <span className="min-w-0 flex-1 truncate font-semibold text-black">{sku.name}</span>
                    <span className="shrink-0 font-mono text-xs text-black/50">
                      {sku.barcode || sku.article_number || ''}
                    </span>
                    <span className="shrink-0 tabular-nums font-semibold text-black">
                      €{sku.price.toFixed(2)}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
            </div>

            {linkedStoreCredit ? (
              <div
                className={`mx-3 mb-1 shrink-0 rounded-lg border border-sky-400/40 px-3 py-2 sm:mx-4 ${kassaRecessTrayClass}`}
                data-testid="retail-store-credit-linked"
              >
                <p className="text-sm font-semibold text-sky-200">
                  {t('retailKassaPage.storeCreditLinked')
                    .replace('{amount}', linkedStoreCredit.amount_remaining.toFixed(2))
                    .replace('{n}', String(linkedStoreCredit.source_order_number))}
                </p>
                <p className="text-xs text-white/60">{linkedStoreCredit.credit_code}</p>
                <button
                  type="button"
                  className="mt-1 text-xs font-semibold text-white/80 underline"
                  onClick={() => {
                    playClick()
                    setLinkedStoreCredit(null)
                    focusBarcodeCapture()
                  }}
                >
                  {t('retailKassaPage.storeCreditUnlink')}
                </button>
              </div>
            ) : null}

            {linkedGiftCard ? (
              <div className={`mx-3 mb-1 shrink-0 rounded-lg border border-amber-300/40 px-3 py-2 sm:mx-4 ${kassaRecessTrayClass}`}>
                <p className="text-sm font-semibold text-amber-100">
                  {t('retailKassaPage.giftCardLinked').replace('{amount}', linkedGiftCard.remaining_amount.toFixed(2))}
                </p>
                <p className="text-xs text-white/60">{linkedGiftCard.code}</p>
                <button
                  type="button"
                  className="mt-1 text-xs font-semibold text-white/80 underline"
                  onClick={() => setLinkedGiftCard(null)}
                >
                  {t('retailKassaPage.storeCreditUnlink')}
                </button>
              </div>
            ) : null}

            {loyaltyEnabled && loyaltyScanFeedback ? (
              <div
                role="alert"
                className={`shrink-0 border-b border-amber-400/40 bg-amber-950/90 px-3 py-2 text-sm font-semibold text-amber-100 sm:px-4`}
                data-testid="retail-loyalty-scan-error"
              >
                {loyaltyScanFeedback}
              </div>
            ) : null}

            {loyaltyEnabled && linkedLoyaltyMember ? (
              <div
                className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 sm:px-4 ${KASSA_POS_RULE_BLACK} ${kassaPlateBgClass}`}
                data-testid="retail-loyalty-linked"
              >
                <div className="min-w-0 text-sm font-semibold text-white">
                  <span>
                    {t('retailKassaPage.loyaltyLinked').replace(
                      '{name}',
                      linkedLoyaltyMember.display_name?.trim() ||
                        linkedLoyaltyMember.card_code,
                    )}
                  </span>
                  <span className="ml-2 tabular-nums text-emerald-300">
                    {t('retailKassaPage.loyaltyPointsBalance').replace(
                      '{points}',
                      String(linkedLoyaltyMember.points_balance),
                    )}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {loyaltySettings.redeem_enabled &&
                  cartTotal > 0 &&
                  linkedLoyaltyMember.points_balance > 0 ? (
                    <button
                      type="button"
                      className={`shrink-0 px-3 py-1.5 text-xs font-bold ${retailScanRowBtnClass(false)}`}
                      onClick={() => openLoyaltyRedeemModal()}
                    >
                      {loyaltyRedeemPoints > 0
                        ? t('retailKassaPage.loyaltyRedeemActive').replace(
                            '{points}',
                            String(loyaltyRedeemPoints),
                          )
                        : t('retailKassaPage.loyaltyRedeemOpen')}
                    </button>
                  ) : null}
                  {loyaltyRedeemPoints > 0 ? (
                    <button
                      type="button"
                      className={`shrink-0 px-3 py-1.5 text-xs font-bold ${retailScanRowBtnClass(false)}`}
                      onClick={() => {
                        playClick()
                        clearLoyaltyRedeem()
                      }}
                    >
                      {t('retailKassaPage.loyaltyRedeemClear')}
                    </button>
                  ) : null}
                <button
                  type="button"
                  className={`shrink-0 px-3 py-1.5 text-xs font-bold ${retailScanRowBtnClass(false)}`}
                  onClick={() => {
                    playClick()
                    setLinkedLoyaltyMember(null)
                    setLoyaltyRedeemPoints(0)
                    focusBarcodeCapture()
                  }}
                >
                  {t('retailKassaPage.loyaltyUnlink')}
                </button>
                </div>
              </div>
            ) : null}

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-3 pb-1 pt-1 sm:px-4">
              <div
                className={`flex min-h-0 flex-1 flex-col overflow-hidden ${kassaRecessTrayClass} ${KASSA_POS_BTN_SHAPE}`}
                data-testid="retail-gray-tray"
              >
                {mode === 'exchangeCredit'? (
                  <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 sm:p-4">
                    <p className="text-sm font-bold text-white">{t('retailKassaPage.exchangeTitle')}</p>
                    <p className="text-xs text-white/70">{t('retailKassaPage.exchangeHint')}</p>
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="flex min-w-[8rem] flex-1 flex-col gap-1 text-xs text-white/80">
                        {t('retailKassaPage.exchangeOrderNumberLabel')}
                        <input
                          type="text"
                          inputMode="none"
                          value={exchangeOrderNumberDraft}
                          onChange={(e) => setExchangeOrderNumberDraft(e.target.value)}
                          className={`rounded-lg px-3 py-2 text-base text-black ${KASSA_POS_FIELD}`}
                        />
                      </label>
                      <button
                        type="button"
                        disabled={exchangeLookupBusy}
                        onClick={() => void loadExchangeOrder()}
                        className={`shrink-0 px-4 py-2.5 font-semibold ${kassaLayoutChromeBtnClass(kassaLayout, true)}`}
                      >
                        {exchangeLookupBusy
                          ? t('retailKassaPage.exchangeLoading')
                          : t('retailKassaPage.exchangeLoadOrder')}
                      </button>
                    </div>
                    {exchangeOrderLines ? (
                      <div className="flex min-h-0 flex-1 flex-col gap-2">
                        {exchangeOrderLines.map((line) =>
                          line.quantityReturnable <= 0 ? null : (
                            <div
                              key={line.lineKey}
                              className={`flex flex-wrap items-center gap-2 rounded-lg border border-white/15 px-3 py-2 ${kassaRecessTrayClass}`}
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold text-white">{line.name}</p>
                                <p className="text-xs text-white/60">
                                  €{line.price.toFixed(2)} · {t('retailKassaPage.exchangeSold')}{' '}
                                  {line.quantitySold} · {t('retailKassaPage.exchangeReturnable')}{' '}
                                  {line.quantityReturnable}
                                </p>
                              </div>
                              <label className="flex items-center gap-1 text-xs text-white/80">
                                {t('retailKassaPage.exchangeReturnQty')}
                                <input
                                  type="number"
                                  min={0}
                                  max={line.quantityReturnable}
                                  value={exchangeReturnQty[line.lineKey] ?? 0}
                                  onChange={(e) => {
                                    const v = Math.min(
                                      line.quantityReturnable,
                                      Math.max(0, parseInt(e.target.value || '0', 10) || 0),
                                    )
                                    setExchangeReturnQty((prev) => ({ ...prev, [line.lineKey]: v }))
                                  }}
                                  className="w-14 rounded px-2 py-1 text-center text-black"
                                />
                              </label>
                            </div>
                          ),
                        )}
                      </div>
                    ) : null}
                  </div>
                ) : loading && !barHasLines ? (
                  <p className={`flex flex-1 items-center justify-center px-4 text-center text-sm ${ui.menuEmptyMuted}`}>
                    {t('retailKassaPage.loading')}
                  </p>
                ) : !barHasLines ? (
                  <p className={`flex flex-1 items-center justify-center px-4 text-center text-sm ${ui.menuEmptyMuted}`}>
                    {mode === 'sales'? t('retailKassaPage.scanOnlyHint') : null}
                  </p>
                ) : (
                  <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
                    <div
                      className={`${scanBarRowGridClass} shrink-0 border-b px-3 py-2 text-[10px] font-bold uppercase tracking-wide sm:px-4 ${
                        kassaLayout === 'light'
                          ? 'border-black/10 text-gray-500'
                          : 'border-white/15 text-white/45'
                      }`}
                    >
                      <span>{t('retailKassaPage.barcodeCol')}</span>
                      <span>{t('retailKassaPage.nameCol')}</span>
                      <span>{t('retailKassaPage.size')}</span>
                      <span>{t('retailKassaPage.color')}</span>
                      <span>{t('retailKassaPage.stock')}</span>
                      <span>{t('retailKassaPage.price')}</span>
                      <span className="sr-only">{t('common.delete')}</span>
                    </div>
                    <div
                      ref={scanBarRef}
                      data-testid="retail-kassa-scan-bar"
                      className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overflow-x-auto overscroll-y-contain touch-manipulation p-1.5 sm:p-2 [scrollbar-gutter:stable]"
                    >
                      {mode === 'sales'
                        ? cart.map((l) =>
                            renderScanBarRow(l.sku.lineKey, l.sku, {
                              quantity: l.quantity,
                              onRemove: () => {
                                playClick()
                                updateQty(l.sku.lineKey, 0)
                              },
                            }),
                          )
                        : stockActivity.map((row) => {
                            const note =
                              row.mode === 'goodsReceipt'
                                ? `${t('retailKassaPage.stockAdded').replace('{n}', String(row.delta))} · ${row.sku.stock_quantity}`
                                : `${t('retailKassaPage.stockPlusOne')} · ${row.sku.stock_quantity}`
                            return renderScanBarRow(row.key, row.sku, {
                              stockNote: note,
                              onRemove: () => removeStockActivityLine(row.key),
                            })
                          })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div
              className={`flex shrink-0 items-stretch gap-1.5 border-t py-1 pl-2 pr-2 sm:gap-2 sm:pl-3 sm:pr-3 ${KASSA_POS_RULE_BLACK} ${kassaPlateBgClass}`}
            >
              <button
                type="button"
                aria-pressed={quickMenuOpen}
                data-testid="retail-quick-menu-toggle"
                onClick={() => {
                  playClick()
                  setQuickMenuOpen((open) => !open)
                }}
                className={`flex w-[4.5rem] shrink-0 items-center justify-center px-1 text-center text-[11px] font-bold leading-tight sm:w-[5rem] sm:text-xs ${
                  quickMenuOpen ? 'min-h-[4.25rem] sm:min-h-[4.5rem]' : 'min-h-[2.75rem]'
                } ${kassaLayoutChromeBtnClass(kassaLayout, quickMenuOpen)}`}
              >
                {t('kassaApp.quickMenu')}
              </button>
              {quickMenuOpen ? (
              <div
                className="grid min-w-0 flex-1 items-stretch gap-1.5 overflow-hidden [grid-template-columns:repeat(auto-fit,minmax(min(100%,5.75rem),1fr))] sm:gap-2"
                data-testid="retail-plate-tiles"
              >
                {renderRetailPlateTiles()}
              </div>
              ) : null}
              {quickMenuOpen ? (
              <div
                className={`size-[4.25rem] shrink-0 overflow-hidden rounded-lg border sm:size-[4.5rem] ${KASSA_POS_RULE_BLACK} bg-black/20`}
                data-testid="retail-last-scan-thumb"
              >
                {selectedPreviewSku?.image_url?.trim() ? (
                  <img
                    src={selectedPreviewSku.image_url.trim()}
                    alt={selectedPreviewSku.name}
                    decoding="async"
                    loading="eager"
                    onError={kassaProductImageRetryOnError}
                    className="size-full object-cover"
                  />
                ) : (
                  <div
                    className="flex size-full items-center justify-center text-2xl text-white/25"
                    aria-hidden={!selectedPreviewSku}
                  >
                    {selectedPreviewSku ? '' : null}
                  </div>
                )}
              </div>
              ) : null}
            </div>
          </div>

          <div
            className={`flex min-h-0 w-80 min-w-0 flex-shrink-0 flex-col overflow-hidden border-l sm:w-96 lg:w-[380px] ${KASSA_POS_RULE_BLACK} ${kassaPlateBgClass}`}
          >
            <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden px-2.5 pt-3 pb-2 sm:px-3">
              <div
                ref={cartScrollRef}
                className={`flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-y-contain py-0.5 transition-opacity ${
                  numpadPanelVisible ? 'pointer-events-none opacity-[0.28]': 'opacity-100'
                }`}
                data-testid="retail-kassa-cart-scroll"
              >
                {mode !== 'sales'? (
                  stockActivity.length === 0 ? null : (
                    stockActivity
                      .slice()
                      .reverse()
                      .map((row) => (
                        <div
                          key={row.key}
                          role="button"
                          tabIndex={0}
                          data-retail-cart-line={row.key}
                          aria-pressed={selectedListLineKey === row.key}
                          onClick={() => selectRetailListLine(row.key, row.sku)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              selectRetailListLine(row.key, row.sku)
                            }
                          }}
                          className={`${retailListBarShellClass} flex shrink-0 cursor-pointer touch-manipulation items-center gap-2 p-2 transition-[background-color,box-shadow,border-color] ${
                            selectedListLineKey === row.key ? retailListBarSelectedClass : 'hover:bg-neutral-50'
                          }`}
                          data-retail-line-selected={selectedListLineKey === row.key ? 'true': undefined}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-black">{row.sku.name}</p>
                            <p className="text-xs text-black/70">
                              {row.mode === 'goodsReceipt'
                                ? t('retailKassaPage.stockAdded').replace('{n}', String(row.delta))
                                : t('retailKassaPage.stockPlusOne')}{' '}
                              · {t('retailKassaPage.stockNow')}: {row.sku.stock_quantity}
                            </p>
                          </div>
                        </div>
                      ))
                  )
                ) : cart.length === 0 ? null : (
                  cart.map((l) => (
                    <div
                      key={l.sku.lineKey}
                      role="button"
                      tabIndex={0}
                      data-retail-cart-line={l.sku.lineKey}
                      aria-pressed={selectedListLineKey === l.sku.lineKey}
                      onClick={() => selectRetailListLine(l.sku.lineKey, l.sku)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          selectRetailListLine(l.sku.lineKey, l.sku)
                        }
                      }}
                      className={`${retailListBarShellClass} flex shrink-0 cursor-pointer touch-manipulation items-center gap-2 p-2 transition-[background-color,box-shadow,border-color] ${
                        selectedListLineKey === l.sku.lineKey ? retailListBarSelectedClass : 'hover:bg-neutral-50'
                      }`}
                      data-retail-line-selected={selectedListLineKey === l.sku.lineKey ? 'true': undefined}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-black">{l.sku.name}</p>
                        <p className="text-xs tabular-nums text-black/70">
                          {retailSkuSoldByWeightKg(l.sku)
                            ? `${formatRetailWeightKgDisplay(l.quantity, locale)} kg × €${l.sku.price.toFixed(2)} = €${retailPayableForWeightLine(l.sku.price, l.quantity).toFixed(2)}`
                            : `€${l.sku.price.toFixed(2)} × ${l.quantity}`}
                          {(() => {
                            const charge = promoCharges.get(l.sku.lineKey)
                            const promo = parseRetailPromo(l.sku.promoBuy, l.sku.promoFree)
                            if (!charge || !promo || charge.freeQty < 1) return null
                            const note = formatRetailPromoReceiptNote(promo.buy, promo.free, charge.freeQty, {
                              thirdFree: t('retailKassaPage.promoThirdFree'),
                              line: t('retailKassaPage.promoLine'),
                            })
                            return (
                              <span className="block font-semibold text-emerald-700">
                                {note} · €{charge.payable.toFixed(2)}
                              </span>
                            )
                          })()}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        {retailSkuSoldByWeightKg(l.sku) ? (
                          <button
                            type="button"
                            onClick={() => updateQty(l.sku.lineKey, 0)}
                            className={retailListBarRemoveBtnClass}
                            aria-label={t('kassaApp.ariaRemoveLine')}
                          >
                            <KassaCartIconTrash className="h-4 w-4" />
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => updateQty(l.sku.lineKey, l.quantity - 1)}
                              className={retailListBarRemoveBtnClass}
                              aria-label={
                                l.quantity === 1
                                  ? t('kassaApp.ariaRemoveLine')
                                  : t('kassaApp.ariaDecreaseQty')
                              }
                            >
                              {l.quantity === 1 ? <KassaCartIconTrash className="h-4 w-4" /> : '−'}
                            </button>
                            <span className="w-6 text-center text-sm font-bold text-black">{l.quantity}</span>
                            <button
                              type="button"
                              onClick={() => updateQty(l.sku.lineKey, l.quantity + 1)}
                              className={retailListBarRemoveBtnClass}
                              aria-label={t('kassaApp.ariaIncreaseQty')}
                            >
                              +
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
              {lastOrderReceipt != null && lastOrderReceipt.orderNumber > 0 && (
                <p className="shrink-0 text-center text-xs text-emerald-300/90 py-1">
                  {t('retailKassaPage.lastOrder').replace('{n}', String(lastOrderReceipt.orderNumber))}
                </p>
              )}

              <div
                className={`absolute inset-0 z-[3] flex min-h-0 flex-col justify-end overflow-hidden ${KASSA_NUMPAD_PANEL_SLIDE_MOTION} ${
                  numpadPanelVisible ? 'translate-y-0 pointer-events-auto': 'translate-y-full pointer-events-none'
                }`}
                data-testid="retail-numpad-panel"
                aria-hidden={!numpadPanelVisible}
              >
                <div className="flex min-h-[15rem] flex-1 flex-col justify-end">
                  <div className={`mb-3 flex shrink-0 items-center gap-2.5 rounded-xl px-2.5 py-2 ${ui.numpadBarBg}`}>
                    {showKassaStaffClockButton ? (
                      <button
                        type="button"
                        onClick={() => openStaffClockModal()}
                        className={`shrink-0 active:scale-[0.98] transition-all ${ui.clockTileBg} ${ui.clockTileHover}`}
                        title={t('staffClock.buttonTitle')}
                        aria-label={t('staffClock.buttonTitle')}
                      >
                        <KassaAnalogClock size={72} />
                      </button>
                    ) : null}
                    <input
                      type="text"
                      value={numpadValue}
                      readOnly
                      tabIndex={-1}
                      aria-label={t('kassaApp.numpadPlaceholder')}
                      className={`min-w-0 flex-1 border-none bg-transparent text-right text-2xl font-bold outline-none sm:text-3xl ${ui.numpadInput}`}
                    />
                  </div>
                  <div
                    className="grid shrink-0 grid-cols-4 touch-manipulation select-none gap-2.5 [grid-template-rows:repeat(4,minmax(2.75rem,1fr))]"
                    onClick={(e) => {
                      const el = (e.target as HTMLElement).closest('[data-retail-numpad-key]')
                      if (!el || !(el instanceof HTMLElement)) return
                      const k = el.dataset.retailNumpadKey
                      if (k) handleNumpad(k)
                    }}
                  >
                    {RETAIL_NUMPAD_KEYS.map((key) => (
                      <button
                        key={key}
                        type="button"
                        data-retail-numpad-key={key}
                        className={
                          kassaLayout === 'light'
                            ? ui.numpadKeyNum
                            : `${RETAIL_GRAY_BTN_FACE} min-h-[2.75rem] font-bold text-xl touch-manipulation select-none`
                        }
                      >
                        {key}
                      </button>
                    ))}
                  </div>
                  {numpadValue && parseFloat(numpadValue) > 0 ? (
                    <button
                      type="button"
                      data-testid="retail-add-custom-amount"
                      onClick={addCustomAmountFromNumpad}
                      className={`mt-3 shrink-0 touch-manipulation py-4 text-base font-bold ${kassaLayoutChromeBtnClass(kassaLayout, true)}`}
                    >
                      {t('kassaApp.addAmount').replace('{amount}', parseFloat(numpadValue || '0').toFixed(2))}
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            <div
              className={`shrink-0 border-t px-3 py-2 space-y-2.5 ${KASSA_POS_RULE_BLACK}`}
            >
              <div className="flex w-full touch-manipulation select-none gap-3">
                <div
                  role="status"
                  aria-live="polite"
                  className={`flex min-h-[3.35rem] w-full min-w-0 items-center justify-between gap-2 px-3 py-2.5 sm:min-h-[3.65rem] ${kassaLayoutTotalStripClass(kassaLayout)}`}
                >
                  <span className={`shrink-0 text-lg font-bold tracking-[0.04em] sm:text-xl ${ui.numpadMeta}`}>
                    {mode === 'sales'
                      ? t('kassaApp.cartTotal')
                      : mode === 'exchangeCredit'
                        ? t('retailKassaPage.exchangeCreditTotalLabel')
                        : t('retailKassaPage.stockScans')}
                  </span>
                  <span
                    className={`min-w-0 truncate text-right font-bold tabular-nums tracking-tight text-[1.75rem] sm:text-[2rem] ${
                      mode === 'sales'? 'text-red-500': mode === 'exchangeCredit'? 'text-sky-300': 'text-emerald-300'
                    }`}
                  >
                    {mode === 'sales'
                      ? `€${payTotal.toFixed(2)}`
                      : mode === 'exchangeCredit'
                        ? `€${exchangeCreditIssueTotal.toFixed(2)}`
                        : String(stockActivity.reduce((s, r) => s + r.delta, 0))}
                  </span>
                </div>
                {mode === 'sales' && loyaltyDiscountEuro > 0 ? (
                  <p className="text-right text-xs font-semibold text-emerald-300">
                    {t('retailKassaPage.loyaltyDiscountLine')
                      .replace('{points}', String(loyaltyRedeemPoints))
                      .replace('{euro}', loyaltyDiscountEuro.toFixed(2))}
                  </p>
                ) : null}
                {mode === 'sales' && storeCreditEuro > 0 ? (
                  <p className="text-right text-xs font-semibold text-sky-300">
                    {t('retailKassaPage.storeCreditDiscountLine').replace(
                      '{euro}',
                      storeCreditEuro.toFixed(2),
                    )}
                  </p>
                ) : null}
              </div>
              {mode === 'sales' ? (
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={!selectedListLineKey}
                    onClick={() => {
                      setDiscountOpen('line')
                      setDiscountDraft('')
                    }}
                    className={`px-2 py-2 text-xs font-bold ${kassaLayoutChromeBtnClass(kassaLayout, false)}`}
                  >
                    {t('retailKassaPage.lineDiscount')}
                  </button>
                  <button
                    type="button"
                    disabled={cart.length === 0}
                    onClick={() => {
                      setDiscountOpen('ticket')
                      setDiscountDraft('')
                    }}
                    className={`px-2 py-2 text-xs font-bold ${kassaLayoutChromeBtnClass(kassaLayout, false)}`}
                  >
                    {t('retailKassaPage.ticketDiscount')}
                  </button>
                  <button
                    type="button"
                    aria-pressed={wantInvoice}
                    onClick={() => setWantInvoice((v) => !v)}
                    className={`px-2 py-2 text-xs font-bold ${kassaLayoutChromeBtnClass(kassaLayout, wantInvoice)}`}
                  >
                    {t('retailKassaPage.invoiceButton')}
                  </button>
                </div>
              ) : null}
              {discountOpen ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="rounded-lg bg-white/10 px-2 py-1 text-xs text-white" onClick={() => setDiscountKind('percent')}>%</button>
                  <button type="button" className="rounded-lg bg-white/10 px-2 py-1 text-xs text-white" onClick={() => setDiscountKind('amount')}>€</button>
                  <input
                    value={discountDraft}
                    onChange={(e) => setDiscountDraft(e.target.value)}
                    inputMode="none"
                    className="w-24 rounded-lg px-2 py-1 text-black"
                  />
                  <button
                    type="button"
                    className="rounded-lg bg-white px-3 py-1 text-xs font-bold text-black"
                    onClick={() => {
                      const value = Number(discountDraft.replace(',', '.'))
                      if (!Number.isFinite(value) || value <= 0) return
                      const discount: RetailDiscount = { kind: discountKind, value }
                      if (discountOpen === 'ticket') setTicketDiscount(discount)
                      else if (selectedListLineKey) {
                        setCart((prev) =>
                          prev.map((line) =>
                            line.sku.lineKey === selectedListLineKey ? { ...line, lineDiscount: discount } : line,
                          ),
                        )
                      }
                      setDiscountOpen(null)
                    }}
                  >
                    OK
                  </button>
                </div>
              ) : null}
              <div className="grid grid-cols-3 touch-manipulation select-none gap-3">
                {mode === 'sales'? (
                  <>
                    <button
                      type="button"
                      onClick={() => void openCashDrawer(undefined, { retailDrawer: true })}
                      className={`flex items-center justify-center px-2 py-3 ${retailSidebarFooterActionMinH} ${kassaLayoutChromeBtnClass(kassaLayout, false)}`}
                      title={t('kassaApp.drawerOpen')}
                    >
                      <span className={kassaSidebarActionLabelClass}>{t('kassaApp.drawerOpen')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={cart.length === 0 || draftBonPrinting}
                      onClick={() => void printDraftBonFromCart()}
                      className={`flex items-center justify-center px-2 py-3 ${retailSidebarFooterActionMinH} ${kassaLayoutChromeBtnClass(kassaLayout, false)}`}
                      title={t('kassaApp.cartBonTitle')}
                    >
                      <span className={kassaSidebarActionLabelClass}>
                        {draftBonPrinting ? t('kassaReceipt.printSending') : t('kassaApp.cartBon')}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={clearCart}
                      disabled={cart.length === 0}
                      className={`flex items-center justify-center px-2 py-3 ${retailSidebarFooterActionMinH} ${retailFooterRemoveBtnClass}`}
                      title={t('kassaApp.remove')}
                    >
                      <span className={kassaSidebarActionLabelClass}>{t('kassaApp.remove')}</span>
                    </button>
                  </>
                ) : mode === 'exchangeCredit'? (
                  <button
                    type="button"
                    onClick={() => switchMode('sales')}
                    className={`col-span-3 flex items-center justify-center px-2 py-3 ${retailSidebarFooterActionMinH} ${kassaLayoutChromeBtnClass(kassaLayout, false)}`}
                  >
                    <span className={kassaSidebarActionLabelClass}>
                      {t('retailKassaPage.exchangeGoToSales')}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={clearStockActivity}
                    disabled={stockActivity.length === 0}
                    className={`col-span-3 flex items-center justify-center px-2 py-3 ${retailSidebarFooterActionMinH} ${kassaLayoutChromeBtnClass(kassaLayout, false)}`}
                    title={t('kassaApp.remove')}
                  >
                    <span className={kassaSidebarActionLabelClass}>{t('retailKassaPage.clearStockLog')}</span>
                  </button>
                )}
              </div>
              <div className="flex touch-manipulation select-none gap-2.5">
                <button
                  type="button"
                  aria-pressed={numpadPanelVisible}
                  data-testid="retail-numpad-toggle"
                  onClick={toggleNumpadPanel}
                  className={`flex items-center justify-center px-3 py-3.5 ${retailSidebarFooterPrimaryMinH} ${KASSA_SIDEBAR_FOOTER_LEFT_COL} ${kassaLayoutChromeBtnClass(kassaLayout, numpadPanelVisible)}`}
                  title={t('kassaApp.numpadToggle')}
                >
                  <span className={kassaSidebarActionLabelClass}>{t('kassaApp.numpadToggle')}</span>
                </button>
                {mode === 'sales'? (
                  <button
                    type="button"
                    data-testid="retail-kassa-checkout"
                    onClick={() => {
                      if (cart.length === 0) return
                      if (blockSaleWithoutStaffIfNeeded()) return
                      setShowPaymentModal(true)
                      playClick()
                    }}
                    disabled={cart.length === 0}
                    className={`flex min-w-0 flex-1 items-center justify-center py-3.5 text-xl font-bold sm:text-[1.35rem] ${retailSidebarFooterPrimaryMinH} ${kassaLayoutCheckoutBtnClass(kassaLayout)}`}
                  >
                    {t('kassaApp.checkout')}
                  </button>
                ) : mode === 'exchangeCredit'? (
                  <button
                    type="button"
                    data-testid="retail-issue-store-credit"
                    disabled={
                      !exchangeOrderLines ||
                      exchangeCreditIssueTotal <= 0 ||
                      exchangeIssueBusy
                    }
                    onClick={() => void issueExchangeStoreCredit()}
                    className={`flex min-w-0 flex-1 items-center justify-center py-3.5 text-lg font-bold sm:text-xl ${retailSidebarFooterPrimaryMinH} ${kassaLayoutCheckoutBtnClass(kassaLayout)}`}
                  >
                    {exchangeIssueBusy
                      ? t('retailKassaPage.exchangeIssuing')
                      : t('retailKassaPage.exchangeIssueCredit')}
                  </button>
                ) : (
                  <div
                    className={`flex min-w-0 flex-1 items-center justify-center py-3.5 text-base font-semibold text-white/80 sm:text-lg ${retailSidebarFooterPrimaryMinH} ${kassaLayoutTotalStripClass(kassaLayout)}`}
                  >
                    {stockBusy ? t('retailKassaPage.paying') : t('retailKassaPage.stockAutoSave')}
                  </div>
                )}
              </div>
            </div>
          </div>
            </div>
          </div>
        </div>
      </div>
      <RetailKassaChristmasSleighOverlay
        enabled={retailSeasonalSleighEnabled}
        layoutReady={retailSleighTilesReady}
        tenantSlug={tenant}
      />
    </div>
  )
}
