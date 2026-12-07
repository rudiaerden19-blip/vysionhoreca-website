'use client'

import {
  Suspense,
  memo,
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
  useCallback,
  startTransition,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import dynamic from 'next/dynamic'
import { flushSync } from 'react-dom'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  MenuProduct,
  MenuCategory,
  ProductOption,
  ProductOptionChoice,
  dedupeCatalogById,
  getMenuCategories,
  invalidateMenuCategoriesCache,
  getMenuProducts,
  getProductsWithOptions,
  getAllMenuProductOptionsForTenant,
  getOptionsForProduct,
  getTenantSettings,
  TenantSettings,
  compareMenuProductsBySortOrder,
} from '@/lib/admin-api'
import { supabase } from '@/lib/supabase'
import { adminDb } from '@/lib/admin-db-client'
import { useLanguage } from '@/i18n'
import { getSoundsEnabled, setSoundsEnabled, playClick, playAddToCart, playRemove, playSuccess, playCashRegister, playCheckout, initAudio, prewarmAudio, playOrderNotification, activateAudioForIOS } from '@/lib/sounds'
import { prefetchProductImageUrls } from '@/lib/offline-product-images'
import { kassaProductImageRetryOnError } from '@/lib/kassa-img-retry'
import { KassaCartIconPencil, KassaCartIconTrash } from '@/lib/kassa-ui-icons'
import { allTenantModulesTrue, type TenantModuleId } from '@/lib/tenant-modules'
import {
  buildHamburgerModules,
  filterHamburgerModulesForAccess,
  isAdminSubmenuEnabled,
} from '@/lib/admin-hamburger-modules'
import { useTenantModuleFlagsContext } from '@/lib/tenant-module-flags-context'
import {
  tenantShouldPollReservations,
  tenantShouldPollWebshopNewOrders,
} from '@/lib/tenant-module-runtime'
import {
  buildKassaNewOrderAlert,
  resolveKassaStartupOrderAlert,
} from '@/lib/kassa-webshop-new-order-alert'
import {
  normalizeReservationStatus,
  reservationStatusNeedsOwnerAlert,
} from '@/lib/reservation-owner-alert'
import {
  appLocaleToBcp47,
  escapeReceiptHtml,
  KASSA_PRINT_RECEIPT_STYLES,
  printReceiptHtmlDocument,
  printStaffSalesSummaryReceipt,
} from '@/lib/print-receipt-html'
import {
  sendToVysionPrintAgent,
  isAndroidTabletPrintClient,
  fetchPrintAgentHealth,
  printAgentHasDedicatedKitchenPrinter,
  openCashDrawer,
  type VysionPrintAgentSendContext,
} from '@/lib/vysion-print-agent-client'
import {
  buildKassaPrintAgentOrderItem,
  buildKassaPrintAgentReceiptHeadingNames,
} from '@/lib/kassa-print-agent-order-data'
import {
  kassaNumpadCustomLineCanAdd,
  kassaNumpadShowsCustomLinePanel,
  parseKassaNumpadAmount,
} from '@/lib/kassa-numpad-custom-amount'
import { KASSA_OSK_PROGRAMMATIC_INPUT_EVENT } from '@/lib/dom-input-value'
import { seedKassaOskControlledFieldEditState } from '@/lib/kassa-azerty-osk'
import {
  isValidLanPrintHost,
  probeLocalVysionPrintAgent,
  readLanPrintHostForTenant,
  writeLanPrintHostForTenant,
} from '@/lib/kassa-lan-print'
import { kassaShowsDrawerInsteadOfBtwBon } from '@/lib/kassa-footer-drawer'
import { isKassaThermalPrintDisabled } from '@/lib/kassa-thermal-print-disabled'
import {
  shouldNonBlockKassaPaidReceiptPrint,
  shouldSkipBuddyKitchenOnKassaDraftBon,
} from '@/lib/kassa-draft-bon-skip-buddy-kitchen'
import {
  offlineDbLoadMenuSnapshot,
  offlineDbSaveMenuSnapshot,
  offlineDbSetOrderQueue,
} from '@/lib/kassa-offline-db'
import { AccountMenuSessionBlock } from '@/components/AccountMenuSessionBlock'
import {
  clearPublicDemoSession,
  isMarketingDemoTenantSlug,
  publicDemoSessionMatchesTenant,
} from '@/lib/demo-links'
import { cache, cacheKey } from '@/lib/cache'
import {
  mergeProductIdsWithOptions,
  productIdsWithActiveOptionsFromMap,
  readCachedProductOptions,
  shouldFetchProductOptionsFallback,
} from '@/lib/kassa-menu-product-options'
import { createKassaThemeForLayout } from '@/lib/kassa-pos-register-ui-theme'
import {
  kassaClassicMenuTileInteractionClass,
  kassaClassicTileBlueClass,
  ohGreenClassicFlatMenuTiles,
} from '@/lib/kassa-classic-tiles'
import {
  KASSA_LIGHT_BTN_FACE,
  KASSA_LIGHT_BTN_FACE_ON,
  KASSA_LIGHT_ORDER_TYPE_BTN_FACE,
  KASSA_LIGHT_ORDER_TYPE_BTN_FACE_ON,
  KASSA_LIGHT_REMOVE_BTN_FACE,
  KASSA_LIGHT_MENU_TILE_BORDER,
  KASSA_LIGHT_MENU_TILE_BORDER_CLASS,
  KASSA_LIGHT_CART_VAK_CLASS,
  KASSA_LIGHT_CART_VAK_SHELL,
  KASSA_LIGHT_CART_QTY_BTN_FACE,
  KASSA_LIGHT_HEADER_LINK_LABEL,
  KASSA_LIGHT_ORDER_TYPE_LABEL,
  KASSA_LIGHT_SIDEBAR_ACTION_LABEL,
  KASSA_LIGHT_SIDEBAR_ZONE_LABEL,
  kassaLayoutCheckoutBtnClass,
  kassaLayoutMenuScrollFlatBgClass,
  kassaLayoutPlateBgClass,
  kassaLayoutPosChrome,
} from '@/lib/kassa-layout-chrome'
import { KassaModePicker } from '@/components/kassa/KassaModePicker'
import {
  isOntbijthuisjeHotmixTenant,
  ONTBIJTHUISJE_HOTMIX_URL,
} from '@/lib/kassa-ontbijthuisje-hotmix'
import { KassaSoundActivationScreen } from '@/components/kassa/KassaSoundActivationGate'
import { useKassaHelpVideoSession } from '@/components/kassa/KassaHelpVideoSession'
import {
  kassaUiLayoutUsesPosLuxury,
} from '@/lib/kassa-ui-layout'
import {
  isBlonkysFlatBlackKassaTenant,
  KASSA_BLONKYS_FLAT_HTML_CLASS,
  KASSA_BLONKYS_KEEP_CHROME_CLASS,
  blonkysSpeelsCategoryStripButtonClass,
  blonkysSpeelsQuickMenuPanelButtonClass,
  KASSA_BLONKYS_FLY_MENU_CLASS,
  KASSA_BLONKYS_FLY_MENU_HEADER_CLASS,
} from '@/lib/blonkys-flat-kassa-buttons'
import {
  isOhGreenKassaTenant,
  kassaCartLinesPricedToGross,
  kassaLineGrossEuro,
  kassaTicketDiscountFromGross,
} from '@/lib/kassa-oh-green-discount'
import {
  KASSA_POS_BTN_SHAPE,
  kassaPosCheckoutButtonClass,
  KASSA_SPEELS_MENU_RECESS_TRAY_CLASS,
  KASSA_SPEELS_SIDEBAR_CART_VAK_CLASS,
  KASSA_POS_RULE_BLACK,
  KASSA_POS_QUICK_MENU_LIFT_SHADOW,
  KASSA_POS_SELECTED_ACCENT_TEXT,
  KASSA_POS_ZONE_BTN_LABEL,
  KASSA_SIDEBAR_FOOTER_BTN_LABEL,
  KASSA_SIDEBAR_FOOTER_LEFT_COL,
  KASSA_NUMPAD_CART_RECESS_MOTION,
  KASSA_NUMPAD_PANEL_SLIDE_MOTION,
  KASSA_POS_CART_THUMB_SHELL,
  KASSA_MENU_TILE_TOUCH_PRESS,
  KASSA_MENU_TILE_TOUCH_PRESS_OVERLAY,
  KASSA_POS_MENU_TILE_BUTTON_BASE,
  KASSA_SPEELS_MENU_TILE_BUTTON_BASE,
  KASSA_POS_MENU_TILE_IMAGE_WELL,
  KASSA_POS_MENU_TILE_IMAGE_WELL_SXGA,
  KASSA_POS_MENU_TILE_IMG_CLASS,
  KASSA_POS_MENU_TILE_IMG_FRAME,
  KASSA_POS_MENU_TILE_IMAGE_FILM,
  KASSA_POS_MENU_TILE_LABEL_CLASS,
  KASSA_POS_MENU_TILE_LABEL_CLASS_SXGA,
  KASSA_POS_MENU_TILE_LABEL_WRAP,
  KASSA_POS_MENU_TILE_LABEL_WRAP_SXGA,
  KASSA_SPEELS_MENU_TILE_LABEL_CLASS,
  KASSA_SPEELS_MENU_TILE_LABEL_CLASS_SXGA,
  KASSA_SPEELS_MENU_TILE_LABEL_WRAP,
  KASSA_SPEELS_MENU_TILE_LABEL_WRAP_SXGA,
  KASSA_POS_MENU_TILE_OPTS_BADGE,
  KASSA_POS_MENU_TILE_PLACEHOLDER_WELL,
  KASSA_POS_MENU_TILE_PLACEHOLDER_WELL_SXGA,
  KASSA_POS_MENU_TILE_QTY_BADGE,
  KASSA_SPEELS_MENU_TILE_IMAGE_WELL,
  KASSA_SPEELS_MENU_TILE_IMAGE_WELL_SXGA,
  KASSA_SPEELS_MENU_TILE_IMG_FRAME,
  KASSA_SPEELS_MENU_TILE_IMAGE_FILM,
  KASSA_SPEELS_MENU_TILE_PLACEHOLDER_WELL,
  KASSA_SPEELS_MENU_TILE_PLACEHOLDER_WELL_SXGA,
  kassaPosButtonClass,
  kassaSpeelsBlackGlossButtonClass,
  kassaSpeelsGrayChromeButtonClass,
  kassaSpeelsGrayUtilityButtonClass,
  kassaSpeelsOrderTypeButtonClass,
  kassaSpeelsRedGlossButtonClass,
  kassaSpeelsGreenGlossButtonClass,
  kassaSpeelsBlueGlossButtonClass,
  kassaSpeelsCategoryStripButtonClass,
  KASSA_SPEELS_TOP_CHROME_BTN_CLASS,
  KASSA_SPEELS_TENANT_NAME_CLASS,
  kassaPosRemoveButtonClass,
  kassaPosQuickMenuPanelButtonClass,
  kassaPosCartQtyButtonClass,
  kassaPosCartTrashButtonClass,
  kassaPosRaisedStripClass,
} from '@/lib/kassa-pos-surface'
import {
  authFetch,
  buildShopInternalReturnPath,
  isOwnerSessionFreshForTenant,
  isSuperAdminLoggedIn,
} from '@/lib/auth-headers'
import {
  attemptCloseThenOrNavigate,
  applyOwnerOnlyLogoutCleanup,
  broadcastTenantOwnerLogout,
  setTerminalLogout,
} from '@/lib/session-broadcast'
import {
  isDuplicateKassaClientViolation,
  isLikelyOfflineOrNetworkPersistFailure,
} from '@/lib/kassa-supabase-guards'
import { fetchOrderNumberByKassaClientUuid } from '@/lib/kassa-fetch-order-number'
import { formatKassaNumpadHeaderDate } from '@/lib/format-kassa-header-date'
import { appendKassaCloseTipToAbsoluteLoginUrl } from '@/lib/shop-login-kassa-tip'
import { syncZReportAfterOrderSafe } from '@/lib/kassa-z-sync-safe'
import {
  KASSA_DEFAULT_ORDER_TYPE,
  resolveKassaOrderTypeOnLoad,
  writeKassaOrderTypeChoice,
} from '@/lib/kassa-order-type-choice'
import { KassaTablePickerGrid } from '@/components/kassa/KassaTablePickerGrid'
import { KassaRegisterSuspenseFallback } from '@/components/KassaRegisterSuspenseFallback'
import type {
  KassaCartItem as CartItem,
  KassaSelectedChoice as SelectedChoice,
  KassaRegisterOrderType as OrderType,
  KassaPaymentMethod as PaymentMethodType,
  KassaLastOrderReceipt,
} from '@/lib/kassa-cart-types'
import { kassaReceiptTableNumber } from '@/lib/kassa-cart-types'
import { mergeCartLinesForTable } from '@/lib/kassa-table-cart-merge'
import {
  buildKassaCartLineKey,
  kassaCartLineOrderNotes,
  kassaCartLineNoteOnProductReceipt,
  kassaDistinctCartLineNotesForReceipt,
  kassaLineNoteTreatAsReceiptName,
  normalizeKassaLineNote,
} from '@/lib/kassa-cart-line-key'
import { transferParkedTableOrder } from '@/lib/kassa-table-order-transfer'
import {
  kassaSidebarShowsOrderLinePanel,
  normalizeKassaTableNumber as kassaTableDisplayNumber,
  resolveTableSwitchCartAction,
  showParkedTableLinesInKassaSidebar,
} from '@/lib/kassa-table-park-flow'
import {
  computeBarBonDelta,
  hydrateBarBonWatermarksFromStore,
  loadBarBonWatermarks,
  removeBarBonWatermarkSlot,
  saveBarBonWatermarks,
  seedBarBonWatermarkFromTableLines,
} from '@/lib/kassa-bar-bon-watermark'
import {
  loadKassaActiveStaffFromServer,
  persistKassaActiveStaffToServer,
} from '@/lib/kassa-active-staff-preference'
import { fetchKassaPosState, purgeLegacyKassaLocalStorage } from '@/lib/kassa-pos-state-client'
import {
  KASSA_UI_APPEARANCE_TOGGLE_ENABLED,
  useKassaUiLayoutSync,
} from '@/lib/kassa-register-ui-dark-preference'
import {
  flushOfflineOrdersToSupabase,
  mergeOfflineOrderQueues,
} from '@/lib/kassa-offline-order-queue'
import { isWebshopChannelNewOrder } from '@/lib/admin-api-order-helpers'
import { useKassaOfflineFlushBridge } from '@/lib/use-kassa-offline-flush-bridge'
import type { KassaPayOption } from '@/components/kassa/KassaPaymentModal'
import { KassaPaymentModal } from '@/components/kassa/KassaPaymentModal'
import { isDonerKebabLaakdalCashTenderTenant } from '@/lib/kassa-cash-tender'
import { KassaJetonPaymentModal } from '@/components/kassa/KassaJetonPaymentModal'
import { normalizeKassaJetonDenominations } from '@/lib/kassa-jeton-math'
import {
  isKassaJetonQuickSuccessFlowTenant,
  KASSA_JETON_QUICK_SUCCESS_MODAL_MS,
} from '@/lib/kassa-jeton-quick-success-flow'
import {
  filterCartLinesForLagoonKitchen,
  isLagoonKitchenScreenTenant,
  isTheLagoonTenant,
} from '@/lib/lagoon-kitchen-screen'
import {
  lagoonEveningPickIsCurrent,
  writeLagoonEveningStaffPick,
} from '@/lib/kassa-lagoon-staff-name-gate'
import {
  clearLagoonOwnerPinUnlockIfStrict,
  lagoonKassaMenuPinRequired,
  resolveLagoonPinTenantSlug,
} from '@/lib/lagoon-reports-pin-gate'
import {
  KassaOwnerPinOverlay,
  KASSA_OWNER_PIN_OVERLAY_MENU_Z,
} from '@/components/kassa/KassaOwnerPinOverlay'
import {
  readKassaJetonSalePoint,
  writeKassaJetonSalePoint,
  type KassaJetonSalePoint,
} from '@/lib/kassa-jeton-sale-point'
import { KassaKlantschermQrResultModal } from '@/components/kassa/KassaKlantschermQrResultModal'
import { KassaKlantschermBankPayWaitModal } from '@/components/kassa/KassaKlantschermBankPayWaitModal'
import { KassaTerminalPayModal } from '@/components/kassa/KassaTerminalPayModal'
import { kassaCardPayGoesToCloudTerminal } from '@/lib/kassa-payment-terminal'
import { useKassaCloudTerminals } from '@/lib/kassa-payment-terminal-client'
import { KassaSplitPaymentModal } from '@/components/kassa/KassaSplitPaymentModal'
import { KassaSuccessReceiptModal } from '@/components/kassa/KassaSuccessReceiptModal'
import { KassaProductOptionsModal } from '@/components/kassa/KassaProductOptionsModal'
import { KassaAzertyOskHeaderToggle } from '@/components/kassa/KassaAzertyOskHeaderToggle'
import { isKassaAzertyOskManualOpenEnabled } from '@/lib/kassa-azerty-osk'
import { KassaCheckoutVatModal } from '@/components/kassa/KassaCheckoutVatModal'
import { KassaBtwBonModal } from '@/components/kassa/KassaBtwBonModal'
import { KassaStaffClockModal, KassaStaffSalesSummaryModal } from '@/components/kassa/KassaStaffClockUi'
import KassaNameAccountModal from '@/components/kassa/KassaNameAccountModal'
import { prefetchKassaNameTabs } from '@/lib/kassa-name-tabs-cache'
import { kassaCartLineTotalIncl } from '@/lib/kassa-name-account'
import { kassaNameAccountReceiptDisplayItems } from '@/lib/kassa-name-account-receipt'
import { KassaStaffSalesPickModal } from '@/components/kassa/KassaStaffSalesPickModal'
import { LogoutSoftwareConfirmModal } from '@/components/LogoutSoftwareConfirmModal'
import { parseFloorPlanTablesJson, sanitizeFloorPlanTables, type FloorPlanTable } from '@/lib/kassa-floor-plan-tables'
import {
  displayNumbersWithOpenOrdersInZone,
  FLOOR_PLAN_ZONE_INSIDE,
  FLOOR_PLAN_ZONE_TERRACE,
  floorPlanZoneFromRealtimePayload,
  KASSA_FLOOR_ZONES,
  normalizeFloorPlanZone,
  reconcileFloorPlanTablesWithOpenOrders,
  tableOrderMapKey,
  type FloorPlanZone,
} from '@/lib/kassa-floor-plan-zone'
import {
  filterServerOpenTableSlotsAwaitingDbClear,
  isTableSlotOpenOrderSyncSuppressed,
  mergeOpenTableOrdersServerWithPendingLocal,
} from '@/lib/kassa-open-table-orders-merge'
import {
  kassaCustomerDisplayChannelName,
  isKlantschermQrPayStatusMessage,
  type KassaCustomerDisplayMessage,
  type KassaCustomerDisplayLine,
  KASSA_CUSTOMER_DISPLAY_THANK_YOU_MS,
} from '@/lib/kassa-customer-display'
import {
  createKlantschermSessionToken,
  getOrCreateKlantschermSessionToken,
  klantschermAutoOpenSessionKey,
  klantschermPublicUrl,
  klantschermStorageKey,
  readKlantschermSessionToken,
  writeKlantschermSessionToken,
} from '@/lib/klantscherm-session-token'
import {
  buildCustomerDisplayPopupFeatures,
  heuristicSecondaryBoundsSync,
  prefetchCustomerDisplayBounds,
  positionCustomerDisplayWindow,
  pulseApplyCustomerDisplayBounds,
  readCachedSecondaryBounds,
  resolveSecondaryBoundsViaApi,
  writeCachedSecondaryBounds,
  applyCustomerDisplayWindowBounds,
} from '@/lib/kassa-customer-display-window'
import {
  buildCategoryVatLookupForJurisdiction,
  buildProductCategoryLookup,
  computeInclusiveVatSplitFromCart,
  normalizeCategoryVatPercent,
  normalizeOrderTypeForVat,
  inferVatJurisdictionCountry,
  dineInAndOffPremiseVatRates,
  resolveVatPercentForCartLine,
} from '@/lib/order-vat'
import {
  lagoonForcesUniformVat21,
  resolveTenantBtwPercentage,
  THE_LAGOON_UNIFORM_VAT_PERCENT,
} from '@/lib/lagoon-vat'
import { normalizeKassaCheckoutVatMode } from '@/lib/kassa-checkout-vat-mode'
import { sortKassaCartLinesByMenuCategory } from '@/lib/kassa-cart-grouping'
import {
  computeKassaReceiptVatFromCartLines,
  hydrateKassaCartItemsFromCatalog,
  kassaReceiptVatFromPersistedOrder,
} from '@/lib/kassa-receipt-vat'
import {
  buildKassaVatInvoiceItemRows,
  buildKassaVatInvoiceThermalLines,
  formatKassaVatInvoiceNumber,
} from '@/lib/kassa-vat-invoice-layout'
import {
  isSxga17CssViewport,
  kassaDefaultMenuGridTailwindCols,
  readKassaIpadClientFromWindow,
  readKassaViewportProfileFromWindow,
} from '@/lib/kassa-viewport-profile'
import {
  isKassaLayoutPreviewSearchParams,
  resolveKassaLayoutPreviewChrome,
} from '@/lib/kassa-layout-preview'
import { useKassaPosViewportBootstrap } from '@/hooks/useKassaPosViewportBootstrap'
import { useKassaViewportProfileHref } from '@/hooks/useKassaViewportProfileHref'
import {
  estimateKassaSidebarWidthPxForInnerWidth,
  KASSA_LUXURY_HEADER_TENANT_OVERLAY_PADDING_DEFAULT,
  KASSA_SXGA_HEADER_MENU_LABEL,
  KASSA_SXGA_HEADER_QUICK_LINK_LABEL,
  KASSA_SXGA_LUXURY_HEADER_TENANT_NAME_MAX_WIDTH_CLASS,
  KASSA_SXGA_LUXURY_HEADER_TENANT_NAME_SIZE_CLASS,
  KASSA_SXGA_INLINE_BTN_LABEL,
  KASSA_SXGA_SIDEBAR_ACTION_LABEL,
  KASSA_SXGA_SIDEBAR_ZONE_LABEL,
  kassaViewportChromeCssVars,
} from '@/lib/kassa-viewport-chrome-tokens'
import { readKassaViewportProfileIdFromWindow } from '@/lib/kassa-viewport-profile-id'
import type { KassaViewportProfileId } from '@/lib/kassa-viewport-profile-id'
import {
  fetchKassaViewportProfileSettingsMap,
  resolveKassaChromeTokensForKassa,
  type KassaViewportProfileSettingsMap,
} from '@/lib/kassa-viewport-profile-settings-client'
import {
  type KassaChromeDensity,
  kassaChromeDensityFromProfileId,
  kassaCompactChromeFromProfileId,
  isKassaTabletViewportProfile,
  kassaIpadTabletLayoutActive,
} from '@/lib/kassa-chrome-from-profile'

/** Tik-feedback ná paint — zwakkere touch-terminals blijven UI-updates beter bijbenen */
function scheduleKassaTapSound(play: () => void) {
  queueMicrotask(() => {
    requestAnimationFrame(() => void play())
  })
}

function scheduleAddToCartSound() {
  scheduleKassaTapSound(playAddToCart)
}

/** Kiosk/SXGA‑raster: smalle sidebar + vijf kolommen op `lg`— matcht Tailwind‑raster voor row‑cap. */
function kassaMenuGridColumnCountSxgaViewport(vpWcss: number): number {
  if (!Number.isFinite(vpWcss) || vpWcss <= 0) return 2
  if (vpWcss >= 1024) return 5
  if (vpWcss >= 768) return 4
  if (vpWcss >= 640) return 3
  return 2
}

/** Ruimte titel onder fotobak (SXGA); strak maar leesbare 2‑regellijn op 17″. */
const KASSA_SXGA_LABEL_STRIP_RESERVED_PX = 80
/** Vierkante fotobak ⇒ hoogte = celbreedte */
const KASSA_SXGA_TILE_IMAGE_HEIGHT_FRAC = 1
/** Zelfde als `mt-1.5`tussen foto-strook en naam */
const KASSA_SXGA_IMAGE_TO_TITLE_GAP_PX = 6

function readKassaChromeFlagsFromWindow(): {
  sxgaDense: boolean
  wide15: boolean
  ipadClient: boolean
} {
  if (typeof window !== 'undefined') {
    const preview = resolveKassaLayoutPreviewChrome(new URLSearchParams(window.location.search))
    if (preview) return preview
  }
  const ipadClient = readKassaIpadClientFromWindow()
  if (ipadClient) {
    return { sxgaDense: false, wide15: false, ipadClient: true }
  }
  const vp = readKassaViewportProfileFromWindow()
  return {
    sxgaDense: vp === 'sxga17',
    wide15: vp === 'wide15',
    ipadClient: false,
  }
}

/** Alleen **≈1280×1024 / 17″**. 15″ breedbeeld gebruikt `shouldApplyKassaWide15Chrome`. */
function shouldApplyKassaCompactSquareMonitorTileCap(): boolean {
  return readKassaChromeFlagsFromWindow().sxgaDense
}

/** 15–16″ landschap: compacte chrome, géén SXGA-tegelgeometrie. */
function shouldApplyKassaWide15Chrome(): boolean {
  return readKassaChromeFlagsFromWindow().wide15
}

function readKassaViewportChromeProfileFromWindow(): KassaViewportProfileId {
  return readKassaViewportProfileIdFromWindow()
}
const KASSA_SIDEBAR_FOOTER_LEFT_COL_WIDE15 =
  'w-[7.5rem] min-w-[7.5rem] max-w-[7.5rem] shrink-0'
/** Alleen profiel wide1024 (15″ XGA) — smallere kolom zodat totaalbedrag volledig past. */
const KASSA_SIDEBAR_FOOTER_LEFT_COL_WIDE1024 =
  'w-[5.25rem] min-w-[5.25rem] max-w-[5.25rem] shrink-0'
/** Snel menu + Totaal-balk op 15″ — iets hoger dan overige footerknoppen. */
const KASSA_WIDE15_FOOTER_TOTAL_ROW_MIN_H = 'min-h-[4.25rem]'
/** Alleen wide1024 (15″ XGA): compacter mand-footer. */
const KASSA_WIDE1024_FOOTER_TOTAL_ROW_MIN_H = 'min-h-[3.75rem]'
const KASSA_WIDE1024_SIDEBAR_BTN_TOUCH = 'min-h-[2.85rem] py-1.5'
const KASSA_WIDE1024_FOOTER_BTN_TOUCH = 'min-h-[3rem] py-1.5'
const KASSA_WIDE1024_SIDEBAR_PAIR_BTN_MIN_H = 'min-h-[3.25rem] py-1.5'

/**
 * SXGA (~17″): rij gelijk aan **vierkante foto** (celbreedte) + lichte gap + titel — overige schermen ongemoeid.
 */
function applyKassaMenuSquareMonitorTileRowCap(
  rowH: number,
  gridInnerWidthPx: number,
  menuGridGapPx: number,
  _unusedMaxTileHToCellWLegacy: number,
  viewportCssWidth: number,
): number {
  if (!shouldApplyKassaCompactSquareMonitorTileCap()) return rowH
  const cols = kassaMenuGridColumnCountSxgaViewport(viewportCssWidth)
  const cellW =
    cols > 0
      ? (gridInnerWidthPx - (cols - 1) * menuGridGapPx) / cols
      : gridInnerWidthPx

  const cw = Math.max(1, cellW)
  const imgBandPx = cw * KASSA_SXGA_TILE_IMAGE_HEIGHT_FRAC
  const idealSxgaRowPx = Math.ceil(
    imgBandPx + KASSA_SXGA_IMAGE_TO_TITLE_GAP_PX + KASSA_SXGA_LABEL_STRIP_RESERVED_PX,
  )
  void _unusedMaxTileHToCellWLegacy

  return Math.max(118, Math.min(rowH, idealSxgaRowPx))
}

const KASSA_NUMPAD_KEYS = ['7', '8', '9', '+', '4', '5', '6', '-', '1', '2', '3', '×', 'C', '0', '.', '='] as const

/** Scroll vs tik op embedded touch/WebView (o.a. Elo): kleine beweging telt nog als tik */
const KASSA_TILE_TAP_SLOP_PX = 18
/** Categoriebalk boven producten — reserve bij rijhoogte op categorie-overzicht zodat tegels gelijk blijven. */
const KASSA_CATEGORY_STRIP_LAYOUT_RESERVE_PX_FALLBACK = 49
/** Horizontale categoriebalk: ruimere slop + scroll-as detectie (17″/21″/iPad). */
const KASSA_STRIP_TAP_SLOP_PX = 24
const KASSA_STRIP_SCROLL_AXIS_MIN_PX = 8
const KASSA_STRIP_SCROLL_DELTA_PX = 4

/** Titelbalk: klantscherm + geluid tijdelijk verborgen (code blijft voor later). */
const KASSA_HEADER_HIDE_CUSTOMER_DISPLAY_AND_SOUND = true

const KASSA_HEADER_QUICK_LINK_BTN =
  'inline-flex min-w-0 max-w-full shrink items-center justify-center overflow-hidden rounded-xl bg-[#3C4D6B] font-bold text-white transition-colors hover:bg-[#2D3A52] min-h-[2.65rem] px-2.5 py-2 sm:min-h-[2.85rem] sm:px-3 sm:py-2'
const KASSA_HEADER_QUICK_LINK_LABEL = 'min-w-0 max-w-full truncate text-xs leading-snug sm:text-sm'

const KASSA_LIGHT_HEADER_QUICK_LINK_BTN =
  `inline-flex min-w-0 max-w-full shrink items-center justify-center overflow-hidden rounded-xl font-bold transition-colors min-h-[2.65rem] px-2.5 py-2 sm:min-h-[2.85rem] sm:px-3 sm:py-2 ${KASSA_LIGHT_BTN_FACE}`

const KASSA_CLASSIC_BTN_FACE = 'bg-[#2d2d2d] text-white hover:bg-[#3a3a3a]'
const KASSA_CLASSIC_BTN_FACE_ON =
  'bg-[#2d2d2d] text-white ring-2 ring-white/75 ring-offset-2 ring-offset-[#0f1319]'
/** Zones, besteltype, footer en snelmenu — donkergrijs #2d2d2d. Tegelkleuren blijven. */
const KASSA_CLASSIC_ACTION_BTN_FACE = 'bg-[#2d2d2d] text-white hover:bg-[#3a3a3a]'
const KASSA_CLASSIC_ACTION_BTN_FACE_ON =
  'bg-[#2d2d2d] text-white ring-2 ring-white/75 ring-offset-2 ring-offset-[#0f1319]'
const KASSA_CLASSIC_HEADER_QUICK_LINK_BTN =
  `inline-flex min-w-0 max-w-full shrink items-center justify-center overflow-hidden rounded-xl font-bold transition-colors min-h-[2.65rem] px-2.5 py-2 sm:min-h-[2.85rem] sm:px-3 sm:py-2 ${KASSA_CLASSIC_BTN_FACE}`
const KASSA_CLASSIC_TILE_NAME =
  'm-0 line-clamp-3 text-center text-base font-bold leading-tight tracking-tight text-white sm:text-lg md:text-[1.2rem]'
const KASSA_CLASSIC_TILE_NAME_SXGA =
  'm-0 line-clamp-3 text-center text-sm font-bold leading-tight tracking-tight text-white sm:text-base'
const KASSA_CLASSIC_TILE_PRICE =
  'mt-1.5 text-sm font-bold tabular-nums text-white sm:text-base'
const KASSA_CLASSIC_TILE_PRICE_SXGA =
  'mt-1 text-xs font-bold tabular-nums text-white sm:text-sm'

const KASSA_TERRACE_BTN_FACE = 'bg-emerald-600 text-white hover:bg-emerald-500'
const KASSA_TERRACE_BTN_FACE_ON = 'bg-emerald-600 text-white ring-2 ring-white/80'
const KASSA_REMOVE_BTN_FACE = KASSA_LIGHT_REMOVE_BTN_FACE

/** Alleen Binnen/Terras — groter dan besteltype-knoppen eronder. */
function kassaFloorZoneButtonTouchClass(density: KassaChromeDensity): string {
  if (density === 'wide15') return 'min-h-[3.4rem] py-2.5'
  if (density === 'sxga') return 'min-h-[3.25rem] py-2.5'
  return 'min-h-[2.75rem] py-2'
}

function kassaOrderTypeButtonTouchClass(density: KassaChromeDensity): string {
  if (density === 'wide15') return 'min-h-[3.4rem] py-2.5'
  if (density === 'sxga') return 'min-h-[3.25rem] py-2.5'
  return 'min-h-[3rem] py-2.5'
}

/** Sidebar-footer: touch-vriendelijke hoogte (BTW-bon / Bon / Verwijder). */
function kassaFooterActionTouchMinHClass(density: KassaChromeDensity, denseBill: boolean): string {
  if (density === 'wide15') return 'min-h-[3.5rem] py-2'
  if (density === 'sxga') return 'min-h-[4.75rem] py-2.5'
  if (denseBill) return 'min-h-[4rem] py-2'
  return 'min-h-[4.25rem] py-2.5'
}

/** Op rekening + Verwijder: volle breedte, tekst mag wrappen. */
const KASSA_SIDEBAR_PAIR_BTN_MIN_H = 'min-h-[3.75rem] py-2.5 sm:min-h-[4rem]'

function stoolsFromFloorDecorPayload(data: unknown): { stoolNumber: string; segmentId: string }[] {
  const rawItems = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { items?: unknown }).items)
      ? ((data as { items: unknown[] }).items as unknown[])
      : []
  const list = rawItems as { id?: string; type?: string; stool1?: string; stool2?: string }[]
  const out: { stoolNumber: string; segmentId: string }[] = []
  for (const d of list) {
    if (d.type !== 'bar_segment') continue
    const sid = d.id || ''
    if (d.stool1) out.push({ stoolNumber: d.stool1, segmentId: sid })
    if (d.stool2) out.push({ stoolNumber: d.stool2, segmentId: sid })
  }
  return out
}

async function clearStoolStatusOnFloorDecor(
  tenantSlug: string,
  zone: FloorPlanZone,
  slotNr: string,
): Promise<void> {
  const { data, error } = await supabase
    .from('floor_plan_decor')
    .select('data')
    .eq('tenant_slug', tenantSlug)
    .eq('plan_zone', zone)
    .maybeSingle()
  if (error || data?.data == null) return
  const raw = data.data
  let items: unknown[] = []
  let statuses: Record<string, string> = {}
  if (Array.isArray(raw)) {
    items = raw
  } else if (raw && typeof raw === 'object') {
    const o = raw as { items?: unknown[]; stool_statuses?: Record<string, string> }
    items = o.items ?? []
    statuses = { ...(o.stool_statuses ?? {}) }
  }
  if (!statuses[slotNr]) return
  delete statuses[slotNr]
  void adminDb.upsert(
    'floor_plan_decor',
    {
      tenant_slug: tenantSlug,
      plan_zone: zone,
      data: { items, stool_statuses: statuses },
    } as Record<string, unknown>,
    { tenantSlug: tenantSlug, onConflict: 'tenant_slug,plan_zone' },
  )
}

/** Open kassa-tafelorders: alleen rijen uit Supabase — geen merge met oude localStorage. */
function buildOpenTableOrdersMapFromRows(
  data:
    | {
        table_number: string | null
        items: unknown
        floor_plan_zone?: string | null
        status?: string | null
        order_type?: string | null
        payment_status?: string | null
      }[]
    | null
    | undefined,
): Record<string, CartItem[]> {
  const out: Record<string, CartItem[]> = {}
  if (!data?.length) return out
  for (const row of data) {
    const tn = row.table_number
    const st = String(row.status || '').toLowerCase()
    const ot = String(row.order_type || '').toUpperCase()
    const ps = String(row.payment_status || '').toLowerCase()
    if (ot !== 'DINE_IN') continue
    if (!['open', 'preparing'].includes(st)) continue
    if (ps === 'paid') continue
    if (tn != null && String(tn).trim() !== '' && row.items != null) {
      const zone = normalizeFloorPlanZone(row.floor_plan_zone)
      out[tableOrderMapKey(zone, String(tn).trim())] = row.items as CartItem[]
    }
  }
  return out
}

/** Rijen uit DB voor buildOpenTableOrdersMapFromRows — zelfde bron als adminDb-insert (service role). */
type OpenTableOrderRow = {
  table_number: string | null
  items: unknown
  floor_plan_zone?: string | null
  order_type?: string | null
  status?: string | null
  payment_status?: string | null
}

function isDineInOpenTableDraftRow(row: OpenTableOrderRow): boolean {
  if (String(row.order_type || '').toUpperCase() !== 'DINE_IN') return false
  if (row.table_number == null || String(row.table_number).trim() === '') return false
  const st = String(row.status || '').toLowerCase()
  if (!['open', 'preparing'].includes(st)) return false
  if (String(row.payment_status || '').toLowerCase() === 'paid') return false
  return true
}

/**
 * Open tafelmanden: lees via admin-proxy (service role), net als schrijven — alle kassa-pc's zien identieke data.
 * Anon-Supabase alleen als fallback (bv. demo zonder sessie).
 * `preparing`= keuken heeft "klaar" gezet op open mand; mand blijft zichtbaar tot afrekenen.
 */
async function fetchOpenTableOrdersForTenant(tenantSlug: string): Promise<OpenTableOrderRow[] | null> {
  const adminRes = await adminDb.select<OpenTableOrderRow[]>('orders', {
    tenantSlug: tenantSlug,
    select: 'table_number, items, floor_plan_zone, order_type, payment_status, status',
    in: { status: ['open', 'preparing'] },
    limit: 500,
  })
  if (adminRes.ok && Array.isArray(adminRes.data)) {
    return adminRes.data.filter(isDineInOpenTableDraftRow)
  }
  if (!adminRes.ok && adminRes.error) {
    console.warn('[kassa] open orders admin read failed:', adminRes.error)
  }
  const { data, error } = await supabase
    .from('orders')
    .select('table_number, items, floor_plan_zone, order_type, payment_status, status')
    .eq('tenant_slug', tenantSlug)
    .in('status', ['open', 'preparing'])
    .limit(500)
  if (error) {
    console.warn('[kassa] open orders anon read failed:', error.message)
    return null
  }
  return ((data ?? []) as OpenTableOrderRow[]).filter(isDineInOpenTableDraftRow)
}

/** Zelfde OSK-sync als productmodal — controlled veld luistert op programmatic event. */
function KassaNumpadOskLineNoteInput({
  value,
  onValueChange,
  className,
  placeholder,
  maxLength = 120,
}: {
  value: string
  onValueChange: (next: string) => void
  className: string
  placeholder: string
  maxLength?: number
}) {
  const inputRef = useRef<HTMLInputElement>(null)

  useLayoutEffect(() => {
    const el = inputRef.current
    if (!el) return
    const caret = Math.min(el.selectionStart ?? value.length, value.length)
    seedKassaOskControlledFieldEditState(el, value, caret)
  }, [value])

  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    const onProgrammaticInput = (e: Event) => {
      const detail = (e as CustomEvent<{ value?: string }>).detail
      const next = detail?.value
      if (typeof next !== 'string') return
      flushSync(() => onValueChange(next))
      seedKassaOskControlledFieldEditState(el, next, next.length)
    }
    el.addEventListener(KASSA_OSK_PROGRAMMATIC_INPUT_EVENT, onProgrammaticInput)
    return () => el.removeEventListener(KASSA_OSK_PROGRAMMATIC_INPUT_EVENT, onProgrammaticInput)
  }, [onValueChange])

  return (
    <input
      ref={inputRef}
      type="text"
      data-testid="kassa-numpad-line-note"
      data-kassa-osk-line-note="true"
      value={value}
      maxLength={maxLength}
      onChange={(e) => {
        const next = e.target.value
        onValueChange(next)
        seedKassaOskControlledFieldEditState(e.target, next, e.target.selectionStart ?? next.length)
      }}
      onFocus={(e) => {
        const el = e.currentTarget
        const caret = Math.min(el.selectionStart ?? value.length, value.length)
        seedKassaOskControlledFieldEditState(el, value, caret)
      }}
      placeholder={placeholder}
      className={className}
    />
  )
}

function buildKassaCustomerDisplayLines(cart: CartItem[]): KassaCustomerDisplayLine[] {
  return cart.map((i) => {
    const choicesTotal = (i.choices || []).reduce((s, c) => s + c.price, 0)
    const unit = i.product.price + choicesTotal
    const choiceNames = (i.choices || []).map((c) => c.choiceName).filter(Boolean)
    const choicePart = choiceNames.length > 0 ? `(${choiceNames.join(', ')})`: ''
    const notePart = i.lineNote?.trim() ? ` — ${i.lineNote.trim()}` : ''
    return {
      label: `${i.product.name}${choicePart}${notePart}`,
      qty: i.quantity,
      lineTotal: Math.round(unit * i.quantity * 100) / 100,
    }
  })
}

const KassaFloorPlan = dynamic(() => import('@/components/KassaFloorPlan'), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25" aria-hidden>
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#3C4D6B] border-t-transparent" />
    </div>
  ),
})
const KassaReservationsView = dynamic(() => import('@/components/KassaReservationsView'), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25" aria-hidden>
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#3C4D6B] border-t-transparent" />
    </div>
  ),
})

/** Categorie- en producttegel: witte kaart; foto alleen bovenin, titel in vaste strook eronder (niet over de foto). */
const KASSA_MENU_TILE_BUTTON_CLASS_BASE = [
  `touch-manipulation select-none group relative flex min-h-0 w-full min-w-0 flex-col overflow-hidden rounded-xl ${KASSA_LIGHT_MENU_TILE_BORDER_CLASS} ${KASSA_LIGHT_MENU_TILE_BORDER} bg-white text-left shadow-[0_8px_30px_rgba(0,0,0,0.35)]`,
  'active:shadow-[inset_0_3px_10px_rgba(0,0,0,0.22)] active:ring-2 active:ring-inset active:ring-accent/45',
  KASSA_MENU_TILE_TOUCH_PRESS,
  KASSA_MENU_TILE_TOUCH_PRESS_OVERLAY,
].join(' ')

/** Standaard: rastercel wordt **items-stretch** ⇒ knop moet **`h-full`**. */
const KASSA_MENU_TILE_BUTTON_CLASS = `${KASSA_MENU_TILE_BUTTON_CLASS_BASE} h-full`

/**
 * SXGA: **`h-auto`** — geen groot wit blok onder titel als `gridAutoRows`te ruim rekende;
 * combinatie met **`items-start`** op het grid voor beide grids (cat + product).
 */
const KASSA_MENU_TILE_BUTTON_CLASS_SXGA = `${KASSA_MENU_TILE_BUTTON_CLASS_BASE} h-auto justify-start`

const KASSA_MENU_TILE_IMAGE_WELL =
  'pointer-events-none relative min-h-0 w-full min-w-0 flex-1 overflow-hidden bg-white'

/**
 * SXGA ~17″: **vierkante** fotobak iets grotere tik‑/kijkvlak bij zelfde celbreedte; abs.‑img heeft wél echte hoogte.
 */
const KASSA_MENU_TILE_IMAGE_WELL_SXGA =
  'pointer-events-none relative w-full shrink-0 flex-none aspect-square overflow-hidden bg-white'

/** SXGA placeholder (geen afbeeldings‑URL):zelfde vorm als fotobak. */
const KASSA_MENU_TILE_PLACEHOLDER_WELL_SXGA =
  'pointer-events-none flex w-full shrink-0 flex-none flex-col items-center justify-center overflow-hidden bg-white px-2 aspect-square'

const KASSA_MENU_TILE_IMG_CLASS =
  'pointer-events-none absolute inset-0 box-border h-full w-full select-none object-contain object-center'

/** Kiosk/SXGA: vult het vierkant gelijkmatig op (licht bijsnijden); minder verschil tussen bron‑aspect‑ratio’s. */
const KASSA_MENU_TILE_IMG_CLASS_SXGA_COVER =
  'pointer-events-none absolute inset-0 box-border h-full w-full select-none object-cover object-center'

/** Vaste onderstrook: titel staat onder de afbeelding, niet in de foto. */
const KASSA_MENU_TILE_LABEL_WRAP =
  'pointer-events-none shrink-0 w-full bg-white px-2 pb-2 pt-1.5 sm:px-3'

/** SXGA ~17″: dichter tegen de foto, zelfde horizontale marge als standaard. */
const KASSA_MENU_TILE_LABEL_WRAP_SXGA =
  'pointer-events-none shrink-0 w-full bg-white px-2 pb-1.5 pt-0 mt-1.5 sm:px-3 sm:pb-2 sm:mt-1.5 sm:pt-0'

const KASSA_MENU_TILE_LABEL_CLASS =
  'm-0 line-clamp-1 text-center text-sm font-black leading-tight tracking-tight text-black sm:text-[15px] md:text-base'

/** SXGA 17″: categorie + product gelijk (`md:text-xl`wordt te groot in smalle rastercel). */
const KASSA_MENU_TILE_LABEL_CLASS_SXGA =
  'm-0 line-clamp-1 text-center text-xs font-black leading-tight tracking-tight text-black sm:text-[13px]'

type KassaTileLook = 'light' | 'dark' | 'luxury' | 'speels'

function kassaTileLook(posLuxury: boolean, classicDark: boolean, speels: boolean): KassaTileLook {
  if (speels) return 'speels'
  if (posLuxury) return 'luxury'
  if (classicDark) return 'dark'
  return 'light'
}

type KassaCategoryTileButtonProps = {
  category: MenuCategory
  imageUrl?: string
  tileIndex?: number
  classicGridCols?: number
  sxgaDenseTileLayout?: boolean
  posLuxuryAppearance?: boolean
  classicDarkAppearance?: boolean
  speelsAppearance?: boolean
  classicFlatChrome?: boolean
}

const KassaCategoryTileButton = memo(function KassaCategoryTileButton({
  category,
  imageUrl,
  tileIndex = 0,
  classicGridCols = 6,
  sxgaDenseTileLayout,
  posLuxuryAppearance = false,
  classicDarkAppearance = false,
  speelsAppearance = false,
  classicFlatChrome = false,
}: KassaCategoryTileButtonProps) {
  const look = kassaTileLook(posLuxuryAppearance, classicDarkAppearance, speelsAppearance)
  if (look === 'dark') {
    return (
      <button
        type="button"
        data-kassa-category-id={category.id != null ? String(category.id) : undefined}
        className={`relative overflow-hidden touch-manipulation select-none flex h-full min-h-0 w-full min-w-0 items-center justify-center rounded-xl px-2 py-3 text-left ${kassaClassicMenuTileInteractionClass(classicFlatChrome)} ${kassaClassicTileBlueClass(tileIndex, classicGridCols, classicFlatChrome)}`}
      >
        <p className={sxgaDenseTileLayout ? KASSA_CLASSIC_TILE_NAME_SXGA : KASSA_CLASSIC_TILE_NAME}>
          {category.name}
        </p>
      </button>
    )
  }
  const luxuryChrome = look === 'luxury' || look === 'speels'
  const btnClass =
    look === 'speels'
      ? `${KASSA_SPEELS_MENU_TILE_BUTTON_BASE} ${sxgaDenseTileLayout ? 'h-auto justify-start' : 'h-full'}`
      : luxuryChrome
        ? `${KASSA_POS_MENU_TILE_BUTTON_BASE} ${sxgaDenseTileLayout ? 'h-auto justify-start' : 'h-full'}`
        : sxgaDenseTileLayout
          ? KASSA_MENU_TILE_BUTTON_CLASS_SXGA
          : KASSA_MENU_TILE_BUTTON_CLASS
  const imgWell =
    look === 'speels'
      ? sxgaDenseTileLayout
        ? KASSA_SPEELS_MENU_TILE_IMAGE_WELL_SXGA
        : KASSA_SPEELS_MENU_TILE_IMAGE_WELL
      : look === 'luxury'
      ? sxgaDenseTileLayout
        ? KASSA_POS_MENU_TILE_IMAGE_WELL_SXGA
        : KASSA_POS_MENU_TILE_IMAGE_WELL
      : sxgaDenseTileLayout
        ? KASSA_MENU_TILE_IMAGE_WELL_SXGA
        : KASSA_MENU_TILE_IMAGE_WELL
  const labelWrap =
    look === 'speels'
      ? sxgaDenseTileLayout
        ? KASSA_SPEELS_MENU_TILE_LABEL_WRAP_SXGA
        : KASSA_SPEELS_MENU_TILE_LABEL_WRAP
      : luxuryChrome
      ? sxgaDenseTileLayout
        ? KASSA_POS_MENU_TILE_LABEL_WRAP_SXGA
        : KASSA_POS_MENU_TILE_LABEL_WRAP
      : sxgaDenseTileLayout
        ? KASSA_MENU_TILE_LABEL_WRAP_SXGA
        : KASSA_MENU_TILE_LABEL_WRAP
  const labelClass =
    look === 'speels'
      ? sxgaDenseTileLayout
        ? KASSA_SPEELS_MENU_TILE_LABEL_CLASS_SXGA
        : KASSA_SPEELS_MENU_TILE_LABEL_CLASS
      : luxuryChrome
        ? sxgaDenseTileLayout
          ? KASSA_POS_MENU_TILE_LABEL_CLASS_SXGA
          : KASSA_POS_MENU_TILE_LABEL_CLASS
        : sxgaDenseTileLayout
          ? KASSA_MENU_TILE_LABEL_CLASS_SXGA
          : KASSA_MENU_TILE_LABEL_CLASS

  const noImgTop =
    look === 'speels'
      ? sxgaDenseTileLayout
        ? KASSA_SPEELS_MENU_TILE_PLACEHOLDER_WELL_SXGA
        : KASSA_SPEELS_MENU_TILE_PLACEHOLDER_WELL
      : look === 'luxury'
      ? sxgaDenseTileLayout
        ? KASSA_POS_MENU_TILE_PLACEHOLDER_WELL_SXGA
        : KASSA_POS_MENU_TILE_PLACEHOLDER_WELL
      : sxgaDenseTileLayout
        ? KASSA_MENU_TILE_PLACEHOLDER_WELL_SXGA
        : 'pointer-events-none flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center overflow-hidden bg-white px-2'

  const imgClass =
    luxuryChrome
      ? KASSA_POS_MENU_TILE_IMG_CLASS
      : sxgaDenseTileLayout
        ? KASSA_MENU_TILE_IMG_CLASS_SXGA_COVER
        : KASSA_MENU_TILE_IMG_CLASS

  const imgFrame = look === 'speels'
    ? KASSA_SPEELS_MENU_TILE_IMG_FRAME
    : posLuxuryAppearance
      ? KASSA_POS_MENU_TILE_IMG_FRAME
      : 'relative h-full w-full min-h-0'
  const imgFilm = look === 'speels'
    ? KASSA_SPEELS_MENU_TILE_IMAGE_FILM
    : posLuxuryAppearance
      ? KASSA_POS_MENU_TILE_IMAGE_FILM
      : null

  const categoryTileBody = imageUrl ? (
    <>
      <div className={imgWell}>
        <div className={imgFrame}>
          <img
            src={imageUrl}
            alt={category.name}
            decoding="async"
            loading="eager"
            onError={kassaProductImageRetryOnError}
            className={imgClass}
          />
        </div>
        {imgFilm ? <div className={imgFilm} aria-hidden /> : null}
      </div>
      <div className={labelWrap}>
        <p className={labelClass}>{category.name}</p>
      </div>
    </>
  ) : (
    <>
      <div className={noImgTop}>
        {category.icon ? (
          <span className={`text-5xl ${posLuxuryAppearance ? 'text-neutral-500': 'text-neutral-400'}`}>
            {category.icon}
          </span>
        ) : null}
      </div>
      <div className={labelWrap}>
        <p className={labelClass}>{category.name}</p>
      </div>
    </>
  )

  return (
    <button
      type="button"
      data-kassa-category-id={category.id != null ? String(category.id) : undefined}
      className={btnClass}
    >
      {categoryTileBody}
    </button>
  )
})

type KassaProductTileButtonProps = {
  product: MenuProduct
  inCart: number
  hasOpts: boolean
  tileIndex?: number
  classicGridCols?: number
  sxgaDenseTileLayout?: boolean
  posLuxuryAppearance?: boolean
  classicDarkAppearance?: boolean
  speelsAppearance?: boolean
  classicFlatChrome?: boolean
}

const KassaProductTileButton = memo(function KassaProductTileButton({
  product,
  inCart,
  hasOpts,
  tileIndex = 0,
  classicGridCols = 6,
  sxgaDenseTileLayout,
  posLuxuryAppearance = false,
  classicDarkAppearance = false,
  speelsAppearance = false,
  classicFlatChrome = false,
}: KassaProductTileButtonProps) {
  const { t } = useLanguage()
  const look = kassaTileLook(posLuxuryAppearance, classicDarkAppearance, speelsAppearance)
  if (look === 'dark') {
    return (
      <button
        type="button"
        data-kassa-product-id={product.id != null ? String(product.id) : undefined}
        className={`relative overflow-hidden touch-manipulation select-none flex h-full min-h-0 w-full min-w-0 flex-col items-center justify-center rounded-xl px-2 py-3 text-left ${kassaClassicMenuTileInteractionClass(classicFlatChrome)} ${kassaClassicTileBlueClass(tileIndex, classicGridCols, classicFlatChrome)}`}
      >
        <p className={sxgaDenseTileLayout ? KASSA_CLASSIC_TILE_NAME_SXGA : KASSA_CLASSIC_TILE_NAME}>
          {product.name}
        </p>
        <span className={sxgaDenseTileLayout ? KASSA_CLASSIC_TILE_PRICE_SXGA : KASSA_CLASSIC_TILE_PRICE}>
          €{Number(product.price ?? 0).toFixed(2)}
        </span>
        {inCart > 0 ? (
          <div
            className={`absolute top-1.5 right-1.5 z-20 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-xs font-bold text-white ${
              classicFlatChrome ? '' : 'shadow-md'
            }`}
          >
            {inCart}
          </div>
        ) : null}
        {hasOpts ? (
          <div className="absolute top-1.5 left-1.5 z-20 rounded-md bg-white/20 px-1.5 py-0.5 text-[10px] font-bold text-white">
            {t('kassaApp.optionBadgeShort')}
          </div>
        ) : null}
      </button>
    )
  }
  const luxuryChrome = look === 'luxury' || look === 'speels'
  const btnClass =
    look === 'speels'
      ? `${KASSA_SPEELS_MENU_TILE_BUTTON_BASE} ${sxgaDenseTileLayout ? 'h-auto justify-start' : 'h-full'}`
      : luxuryChrome
        ? `${KASSA_POS_MENU_TILE_BUTTON_BASE} ${sxgaDenseTileLayout ? 'h-auto justify-start' : 'h-full'}`
        : sxgaDenseTileLayout
          ? KASSA_MENU_TILE_BUTTON_CLASS_SXGA
          : KASSA_MENU_TILE_BUTTON_CLASS
  const imgWell =
    look === 'speels'
      ? sxgaDenseTileLayout
        ? KASSA_SPEELS_MENU_TILE_IMAGE_WELL_SXGA
        : KASSA_SPEELS_MENU_TILE_IMAGE_WELL
      : look === 'luxury'
      ? sxgaDenseTileLayout
        ? KASSA_POS_MENU_TILE_IMAGE_WELL_SXGA
        : KASSA_POS_MENU_TILE_IMAGE_WELL
      : sxgaDenseTileLayout
        ? KASSA_MENU_TILE_IMAGE_WELL_SXGA
        : KASSA_MENU_TILE_IMAGE_WELL
  const labelWrap =
    look === 'speels'
      ? sxgaDenseTileLayout
        ? KASSA_SPEELS_MENU_TILE_LABEL_WRAP_SXGA
        : KASSA_SPEELS_MENU_TILE_LABEL_WRAP
      : luxuryChrome
      ? sxgaDenseTileLayout
        ? KASSA_POS_MENU_TILE_LABEL_WRAP_SXGA
        : KASSA_POS_MENU_TILE_LABEL_WRAP
      : sxgaDenseTileLayout
        ? KASSA_MENU_TILE_LABEL_WRAP_SXGA
        : KASSA_MENU_TILE_LABEL_WRAP
  const labelClass =
    look === 'speels'
      ? sxgaDenseTileLayout
        ? KASSA_SPEELS_MENU_TILE_LABEL_CLASS_SXGA
        : KASSA_SPEELS_MENU_TILE_LABEL_CLASS
      : luxuryChrome
        ? sxgaDenseTileLayout
          ? KASSA_POS_MENU_TILE_LABEL_CLASS_SXGA
          : KASSA_POS_MENU_TILE_LABEL_CLASS
        : sxgaDenseTileLayout
          ? KASSA_MENU_TILE_LABEL_CLASS_SXGA
          : KASSA_MENU_TILE_LABEL_CLASS

  const noImgTop =
    look === 'speels'
      ? sxgaDenseTileLayout
        ? `${KASSA_SPEELS_MENU_TILE_PLACEHOLDER_WELL_SXGA} pt-2`
        : `${KASSA_SPEELS_MENU_TILE_PLACEHOLDER_WELL} pt-4`
      : look === 'luxury'
      ? sxgaDenseTileLayout
        ? `${KASSA_POS_MENU_TILE_PLACEHOLDER_WELL_SXGA} pt-2`
        : `${KASSA_POS_MENU_TILE_PLACEHOLDER_WELL} pt-4`
      : sxgaDenseTileLayout
        ? KASSA_MENU_TILE_PLACEHOLDER_WELL_SXGA
        : 'pointer-events-none flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center overflow-hidden bg-white px-2 pt-4'

  const imgClass =
    luxuryChrome
      ? KASSA_POS_MENU_TILE_IMG_CLASS
      : sxgaDenseTileLayout
        ? KASSA_MENU_TILE_IMG_CLASS_SXGA_COVER
        : KASSA_MENU_TILE_IMG_CLASS

  const imgFrame = look === 'speels'
    ? KASSA_SPEELS_MENU_TILE_IMG_FRAME
    : posLuxuryAppearance
      ? KASSA_POS_MENU_TILE_IMG_FRAME
      : 'relative h-full w-full min-h-0'
  const imgFilm = look === 'speels'
    ? KASSA_SPEELS_MENU_TILE_IMAGE_FILM
    : posLuxuryAppearance
      ? KASSA_POS_MENU_TILE_IMAGE_FILM
      : null

  const productTileBody = product.image_url ? (
    <>
      <div className={imgWell}>
        <div className={imgFrame}>
          <img
            src={product.image_url}
            alt={product.name}
            decoding="async"
            loading="eager"
            onError={kassaProductImageRetryOnError}
            className={imgClass}
          />
        </div>
        {imgFilm ? <div className={imgFilm} aria-hidden /> : null}
      </div>
      <div className={labelWrap}>
        <p className={labelClass}>{product.name}</p>
      </div>
    </>
  ) : (
    <>
      <div className={noImgTop}>
        <span className={`text-5xl ${posLuxuryAppearance ? 'text-neutral-500': 'text-neutral-300'}`}></span>
      </div>
      <div className={labelWrap}>
        <p className={labelClass}>{product.name}</p>
      </div>
    </>
  )

  return (
    <button
      type="button"
      data-kassa-product-id={product.id != null ? String(product.id) : undefined}
      className={btnClass}
    >
      {productTileBody}
      {inCart > 0 && (
        <div
          className={
            posLuxuryAppearance
              ? KASSA_POS_MENU_TILE_QTY_BADGE
              : 'absolute top-1.5 right-1.5 z-20 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-xs font-bold text-white shadow-md'
          }
        >
          {inCart}
        </div>
      )}
      {hasOpts && (
        <div
          className={
            posLuxuryAppearance
              ? KASSA_POS_MENU_TILE_OPTS_BADGE
              : 'absolute top-1.5 left-1.5 z-20 rounded-md bg-amber-400 px-1.5 py-0.5 text-xs font-bold text-white shadow'
          }
        >
          {posLuxuryAppearance ? t('kassaApp.optionBadgeShort') : ''}
        </div>
      )}
    </button>
  )
})

/** Unieke sleutel per afgeronde verkoop — zonder tijdstip (dat kan per render/build verschillen). */
function kassaPaidReceiptGuardKey(order: KassaLastOrderReceipt): string {
  const uuid = String(order.kassaClientUuid ?? '').trim()
  if (uuid) return uuid
  const ref = String(order.checkoutReference ?? '').trim()
  const cents = Math.round(order.total * 100)
  return `${order.orderNumber}|${ref}|${cents}`
}

function kassaPaidReceiptDedupeStorageKey(tenantSlug: string, order: KassaLastOrderReceipt): string {
  return `vysion_kassa_paid_print_ok:${tenantSlug}:${kassaPaidReceiptGuardKey(order)}`
}

function snapshotCartItemsForAsyncPrint(items: CartItem[]): CartItem[] {
  return items.map((i) => ({
    ...i,
    product: { ...i.product },
    choices: i.choices?.map((c) => ({ ...c })),
  }))
}

/** Gele bon: alleen tegen dubbeltik binnen deze tijd; daarna altijd opnieuw afdrukken mogelijk. */
const KASSA_DRAFT_RECEIPT_COOLDOWN_MS = 450

function KassaAdminPageInner({ params }: { params: { tenant: string } }) {
  useKassaPosViewportBootstrap()
  const tenant = params.tenant
  const { layout: kassaLayout, dark: kassaAppearanceDark, setLayout: setKassaLayout } =
    useKassaUiLayoutSync(tenant)
  const kassaPosLuxury = kassaUiLayoutUsesPosLuxury(kassaLayout)
  const kassaClassicDark = kassaLayout === 'dark'
  const kassaLight = kassaLayout === 'light'
  const posChrome = kassaLayoutPosChrome(kassaLayout)
  const kassaPlateBgClass = kassaLayoutPlateBgClass(kassaLayout)
  const kassaRecessTrayClass =
    kassaLayout === 'speels'
      ? KASSA_SPEELS_MENU_RECESS_TRAY_CLASS
      : ''
  const router = useRouter()
  const searchParams = useSearchParams()
  const demoFromUrl =
    searchParams.get('demo') === 'bekijk' || searchParams.get('alleen_lezen') === '1'
  const [demoFromMarketingSession, setDemoFromMarketingSession] = useState(false)
  useLayoutEffect(() => {
    if (!isMarketingDemoTenantSlug(tenant)) return
    setDemoFromMarketingSession(publicDemoSessionMatchesTenant(tenant))
  }, [tenant, searchParams])
  const demoViewOnly = demoFromUrl || demoFromMarketingSession
  const ui = useMemo(() => createKassaThemeForLayout(kassaLayout), [kassaLayout])
  const blonkysFlatButtons = isBlonkysFlatBlackKassaTenant(tenant)

  useEffect(() => {
    const html = document.documentElement
    if (kassaAppearanceDark) html.classList.add('kassa-dark-appearance')
    else html.classList.remove('kassa-dark-appearance')
    if (kassaLayout === 'speels') html.classList.add('kassa-speels-layout')
    else html.classList.remove('kassa-speels-layout')
    if (blonkysFlatButtons) html.classList.add(KASSA_BLONKYS_FLAT_HTML_CLASS)
    else html.classList.remove(KASSA_BLONKYS_FLAT_HTML_CLASS)
    return () => {
      html.classList.remove('kassa-dark-appearance')
      html.classList.remove('kassa-speels-layout')
      html.classList.remove(KASSA_BLONKYS_FLAT_HTML_CLASS)
    }
  }, [kassaAppearanceDark, kassaLayout, blonkysFlatButtons])

  const baseUrl = `/shop/${tenant}/admin`
  const { t, locale } = useLanguage()

  const {
    moduleAccess,
    enabledModulesJson,
    featureLabelPrinting,
    loading: moduleFlagsLoading,
  } = useTenantModuleFlagsContext()
  const effectiveAccess = demoViewOnly ? allTenantModulesTrue() : moduleAccess
  const effectiveLabelPrinting = demoViewOnly ? true : featureLabelPrinting
  const effectiveJson = demoViewOnly ? null : enabledModulesJson

  /** Zelfde slider als admin-menu (`sm_reserveringen`), niet alleen module-flag `reservaties`. */
  const kassaReservationsNavEnabled = useMemo(
    () => isAdminSubmenuEnabled('sm_reserveringen', tenant, effectiveAccess, effectiveJson),
    [tenant, effectiveAccess, effectiveJson],
  )

  const filteredHamburgerModules = useMemo(() => {
    const all = buildHamburgerModules(baseUrl, tenant)
    if (!demoViewOnly && moduleFlagsLoading) return []
    return filterHamburgerModulesForAccess(
      all,
      effectiveAccess,
      effectiveLabelPrinting,
      effectiveJson
    )
  }, [baseUrl, tenant, demoViewOnly, moduleFlagsLoading, effectiveAccess, effectiveLabelPrinting, effectiveJson])

  const { open: kassaHelpOpen, openHelp: openKassaHelp } = useKassaHelpVideoSession()
  const [navOpen, setNavOpen] = useState(false)
  const [kassaOpen, setKassaOpen] = useState(false)
  const [flyoutOpen, setFlyoutOpen] = useState<string | null>(null)
  const [onlineSubOpen, setOnlineSubOpen] = useState<string | null>(null)
  const [personeelSubOpen, setPersoneelSubOpen] = useState<string | null>(null)
  const [hamburgerOpen, setHamburgerOpen] = useState(false)
  const [hamburgerSubOpen, setHamburgerSubOpen] = useState<string | null>(null)
  const [hamburgerMenuPinOpen, setHamburgerMenuPinOpen] = useState(false)
  const closeNav = () => { setNavOpen(false); setKassaOpen(false); setFlyoutOpen(null); setOnlineSubOpen(null) }
  // ── Geluid activatie scherm ──────────────────────────────────────────────
  // Eén keer per sessie (sessionStorage). Navigeren binnen de kassa toont het NIET opnieuw.
  // Bij nieuwe browsersessie (volgende ochtend) verschijnt het opnieuw.
  const SESSION_KEY = `vysion_kassa_audio_ok_${tenant}`
  const [soundActivated, setSoundActivated] = useState(() => demoViewOnly)
  const [showSoundActivation, setShowSoundActivation] = useState(false)

  const activateSound = () => {
    // Zelfde singleton AudioContext + notification.mp3 als playOrderNotification (niet aparte AudioContext)
    activateAudioForIOS()
    initAudio()
    prewarmAudio()
    if ('Notification'in window && Notification.permission === 'default') {
      Notification.requestPermission()
    }
    sessionStorage.setItem(SESSION_KEY, 'true')
    setSoundActivated(true)
    setShowSoundActivation(false)
  }

  /** Css-hooks voor scherpere lcd-weergave (globals.css: tekst + afbeeldingen); opruimen bij verlaten kassa */
  useEffect(() => {
    const html = document.documentElement
    const body = document.body
    html.classList.add('vysion-kassa-root')
    body.classList.add('vysion-kassa-root')
    return () => {
      html.classList.remove('vysion-kassa-root')
      body.classList.remove('vysion-kassa-root')
    }
  }, [])

  const [kassaViewportProfileId, setKassaViewportProfileId] = useState<KassaViewportProfileId>(
    () =>
      typeof window !== 'undefined' ? readKassaViewportProfileIdFromWindow() : 'default',
  )
  const [kassaCssViewportMatchesSxga17, setKassaCssViewportMatchesSxga17] = useState(() => {
    if (typeof window === 'undefined') return false
    const vv = window.visualViewport
    const w = Math.max(1, Math.floor(vv?.width != null && vv.width > 0 ? vv.width : window.innerWidth))
    const h = Math.max(1, Math.floor(vv?.height != null && vv.height > 0 ? vv.height : window.innerHeight))
    return isSxga17CssViewport(w, h)
  })
  const [kassaViewportSettingsMap, setKassaViewportSettingsMap] =
    useState<KassaViewportProfileSettingsMap>({})

  const kassaActiveChromeTokens = useMemo(
    () => resolveKassaChromeTokensForKassa(kassaViewportProfileId, kassaViewportSettingsMap),
    [kassaViewportProfileId, kassaViewportSettingsMap],
  )

  /** Lab + zaak: chrome uit profiel-id, niet uit losse viewport-flags. */
  const kassaWide15Chrome = kassaViewportProfileId === 'wide15'
  const kassaWide1024Chrome = kassaViewportProfileId === 'wide1024'
  const kassa15InchLayoutChrome = kassaWide15Chrome || kassaWide1024Chrome
  const kassaSxgaDenseTiles = kassaViewportProfileId === 'sxga'
  const kassaIpadMenuGridCap = kassaIpadTabletLayoutActive(kassaViewportProfileId)
  const kassaTabletViewportChrome = isKassaTabletViewportProfile(kassaViewportProfileId)
  const kassaIpad10Chrome = kassaViewportProfileId === 'ipad_10'
  const kassaIpad129Chrome = kassaViewportProfileId === 'ipad_129'
  /** iPad 10″ + 12,9″: tenantnaam gecentreerd in de headerbalk. */
  const kassaTabletHeaderTenantCentered =
    kassaIpad10Chrome || kassaIpad129Chrome
  const keukenNavHref = useKassaViewportProfileHref(`/keuken/${tenant}`)
  const shopDisplayNavHref = useKassaViewportProfileHref(`/shop/${tenant}/display`)
  const kassaCompactChrome = kassaCompactChromeFromProfileId(kassaViewportProfileId)
  const kassaChromeDensity = kassaChromeDensityFromProfileId(kassaViewportProfileId)

  const kassaLayoutLabPreview = useMemo(() => {
    if (typeof window === 'undefined') return false
    return isKassaLayoutPreviewSearchParams(new URLSearchParams(window.location.search))
  }, [])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const { map } = await fetchKassaViewportProfileSettingsMap()
        if (!cancelled) setKassaViewportSettingsMap(map)
      } catch {
        /* defaults — geen Sentry-reject */
      }
    }
    void load()
    const poll = window.setInterval(() => void load(), 60_000)
    return () => {
      cancelled = true
      clearInterval(poll)
    }
  }, [])

  useEffect(() => {
    const sync = () => {
      try {
        setKassaViewportProfileId(readKassaViewportProfileIdFromWindow())
      } catch {
        setKassaViewportProfileId('default')
      }
      const vv = window.visualViewport
      const w = Math.max(1, Math.floor(vv?.width != null && vv.width > 0 ? vv.width : window.innerWidth))
      const h = Math.max(1, Math.floor(vv?.height != null && vv.height > 0 ? vv.height : window.innerHeight))
      setKassaCssViewportMatchesSxga17(isSxga17CssViewport(w, h))
    }
    sync()
    window.addEventListener('resize', sync)
    window.visualViewport?.addEventListener?.('resize', sync)
    return () => {
      window.removeEventListener('resize', sync)
      window.visualViewport?.removeEventListener?.('resize', sync)
    }
  }, [])

  /** OSK-provider staat naast kassa-app — chrome-vars op html (inset + numpad per profiel). */
  useLayoutEffect(() => {
    if (typeof document === 'undefined') return
    const root = document.documentElement
    const t = kassaActiveChromeTokens
    root.style.setProperty('--kassa-osk-right-inset', `${t.oskRightInsetPx}px`)
    root.style.setProperty('--kassa-osk-numpad-key-max-width', t.oskNumpadKeyWidth)
    root.style.setProperty('--kassa-osk-numpad-strip-width', t.oskNumpadStripWidth)
    return () => {
      root.style.removeProperty('--kassa-osk-right-inset')
      root.style.removeProperty('--kassa-osk-numpad-key-max-width')
      root.style.removeProperty('--kassa-osk-numpad-strip-width')
    }
  }, [
    kassaActiveChromeTokens.oskRightInsetPx,
    kassaActiveChromeTokens.oskNumpadKeyWidth,
    kassaActiveChromeTokens.oskNumpadStripWidth,
  ])

  /** Eerste tik op kassa ontgrendelt audio (sessie al “ok”) zodat poll achtergrond alarm kan afspelen */
  const audioUnlockOnceRef = useRef(false)
  useEffect(() => {
    if (demoViewOnly || !soundActivated || audioUnlockOnceRef.current) return
    const onPointer = () => {
      if (audioUnlockOnceRef.current) return
      audioUnlockOnceRef.current = true
      activateAudioForIOS()
      initAudio()
      window.removeEventListener('pointerdown', onPointer, true)
    }
    window.addEventListener('pointerdown', onPointer, true)
    return () => window.removeEventListener('pointerdown', onPointer, true)
  }, [soundActivated, demoViewOnly])

  const [cart, setCart] = useState<CartItem[]>([])
  const cartRef = useRef<CartItem[]>([])
  useEffect(() => {
    cartRef.current = cart
  }, [cart])
  /** Tafelregels in sidebar: uit na «Voeg toe aan tafel»; leeg veld voor volgende ronde. */
  const [tableOrderLinesInSidebar, setTableOrderLinesInSidebar] = useState(true)
  const [orderType, setOrderType] = useState<OrderType>(KASSA_DEFAULT_ORDER_TYPE)
  const orderTypeTouchedRef = useRef(false)
  const orderTypeTapAtRef = useRef(0)
  const commitOrderType = useCallback((type: OrderType) => {
    orderTypeTouchedRef.current = true
    writeKassaOrderTypeChoice(tenant, type)
    setOrderType(type)
  }, [tenant])
  useEffect(() => {
    if (orderTypeTouchedRef.current) return
    setOrderType(resolveKassaOrderTypeOnLoad(tenant))
  }, [tenant])
  const [tableNumber, setTableNumber] = useState('')
  const [numpadValue, setNumpadValue] = useState('')
  const [numpadLineNote, setNumpadLineNote] = useState('')
  /** Alleen zichtbaar na druk op Num pad; bij opstart/login uit. */
  const [numpadPanelVisible, setNumpadPanelVisible] = useState(false)
  /** Snelmenu dicht tot «Snel menu». */
  const [kassaQuickMenuVisible, setKassaQuickMenuVisible] = useState(false)
  const [showNameAccountModal, setShowNameAccountModal] = useState(false)
  const [ownerCanDeleteOpenNameTab, setOwnerCanDeleteOpenNameTab] = useState(false)
  useEffect(() => {
    if (typeof window === 'undefined') return
    setOwnerCanDeleteOpenNameTab(
      isTheLagoonTenant(tenant) &&
        (isOwnerSessionFreshForTenant(tenant) || isSuperAdminLoggedIn()),
    )
  }, [tenant])
  useEffect(() => {
    if (cart.length > 0) setNumpadPanelVisible(false)
  }, [cart.length])
  /** Minuut-update zodat de datum in de lege numpad-balk rond middernacht klopt. */
  const [numpadBarDate, setNumpadBarDate] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNumpadBarDate(new Date()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  const numpadHeaderDateLabel = useMemo(
    () => formatKassaNumpadHeaderDate(numpadBarDate, locale),
    [numpadBarDate, locale],
  )
  const [soundsOn, setSoundsOn] = useState(true)
  const [isOnline, setIsOnline] = useState<boolean | null>(null)
  const flushOfflineOrdersRef = useRef<() => Promise<void>>(async () => {})
  const [logoutSoftwareConfirmOpen, setLogoutSoftwareConfirmOpen] = useState(false)
  const handleProductClickRef = useRef<(product: MenuProduct) => Promise<void>>(async () => {})
  /** Touch/WebView: voorkom dubbele afhandeling (pointerup + synthetische click). */
  const suppressProductGridClickRef = useRef(false)
  const productTilePointerRef = useRef<{
    pointerId: number
    x: number
    y: number
    chip: HTMLElement | null
  } | null>(null)
  const suppressCategoryGridClickRef = useRef(false)
  const categoryTilePointerRef = useRef<{
    pointerId: number
    x: number
    y: number
    chip: HTMLElement | null
  } | null>(null)
  const suppressCategoryStripClickRef = useRef(false)
  const categoryStripPointerRef = useRef<{
    pointerId: number
    x: number
    y: number
    chip: HTMLElement | null
    scrollLeft: number
  } | null>(null)

  // ── Nieuwe bestelling alarm (exact donor) ────────────────────────────────
  const [newOrderAlert, setNewOrderAlert] = useState<{id: string; orderNumber: number; total: number} | null>(null)
  const [newReservAlert, setNewReservAlert] = useState<{ id: string } | null>(null)
  const newOrderAlertRef = useRef<{id: string; orderNumber: number; total: number} | null>(null)
  const alarmIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const previousOrderIdsRef = useRef<string[]>([])
  const dismissedOrderIdsRef = useRef<string[]>([]) // oranje scherm al getoond, niet opnieuw tonen

  const newReservAlertRef = useRef<{ id: string } | null>(null)
  const previousReservIdsRef = useRef<string[]>([])
  /** Backlog bij openen kassa: geen geluid tot er een echte nieuwe reservering bijkomt (ID of hogere pending-teller). */
  const previousPendingReservCountRef = useRef<number | null>(null)
  const reservationAlarmLatchedRef = useRef(false)

  const [onlineReservNavBlink, setOnlineReservNavBlink] = useState(false)
  /** Nieuwe reserveringen (via poll) nog niet via «Reserveringen» bekeken — blijft rood tot acknowledge. */
  const unacknowledgedNewReservIdsRef = useRef<Set<string>>(new Set())

  const acknowledgeOnlineReservationsNav = useCallback(() => {
    unacknowledgedNewReservIdsRef.current.clear()
    reservationAlarmLatchedRef.current = false
    setOnlineReservNavBlink(false)
    newReservAlertRef.current = null
    setNewReservAlert(null)
    if (typeof window !== 'undefined') {
      ;(window as unknown as { stopReservationAlarm?: () => void }).stopReservationAlarm?.()
    }
  }, [])

  const syncReservNavBlinkFromUnack = useCallback(() => {
    const has = unacknowledgedNewReservIdsRef.current.size > 0
    setOnlineReservNavBlink(has)
    reservationAlarmLatchedRef.current = has
  }, [])
  const stopAlarm = useRef(() => {
    if (alarmIntervalRef.current) {
      clearInterval(alarmIntervalRef.current)
      alarmIntervalRef.current = null
    }
  }).current

  const startAlarm = useRef(() => {
    if (alarmIntervalRef.current) return
    // Speel direct
    playOrderNotification().catch(() => {})
    // Herhaal elke 2 seconden
    alarmIntervalRef.current = setInterval(() => {
      playOrderNotification().catch(() => {})
    }, 2000)
  }).current

  // Alarm blijft spelen (bestellingen + reserveringen delen hetzelfde interval als online orders)
  useEffect(() => {
    if (demoViewOnly) return
    if (newOrderAlert || newReservAlert) {
      if (!alarmIntervalRef.current) startAlarm()
      const verifyInterval = setInterval(() => {
        if ((newOrderAlertRef.current || newReservAlertRef.current) && !alarmIntervalRef.current) startAlarm()
      }, 2000)
      return () => clearInterval(verifyInterval)
    }
  }, [newOrderAlert, newReservAlert, startAlarm, demoViewOnly])

  // Cleanup alarm bij unmount
  useEffect(() => { return () => { if (alarmIntervalRef.current) clearInterval(alarmIntervalRef.current) } }, [])

  // Expose alarm functies globaal (zodat bestellingen pagina alarm kan stoppen)
  useEffect(() => {
    ;(window as any).stopOrderAlarm = () => { stopAlarm(); newOrderAlertRef.current = null; setNewOrderAlert(null) }
    ;(window as any).startOrderAlarm = () => startAlarm()
    ;(window as any).isAlarmRunning = () => alarmIntervalRef.current !== null
  }, [stopAlarm, startAlarm])

  useEffect(() => {
    ;(window as any).stopReservationAlarm = () => {
      newReservAlertRef.current = null
      setNewReservAlert(null)
      void (async () => {
        try {
          const [o, p] = await Promise.all([
            supabase
              .from('orders')
              .select('*', { count: 'exact', head: true })
              .eq('tenant_slug', tenant)
              .eq('status', 'new')
              .in('order_type', ['pickup', 'delivery', 'group']),
            supabase
              .from('reservations')
              .select('*', { count: 'exact', head: true })
              .eq('tenant_slug', tenant)
              .or('status.eq.PENDING,status.eq.pending,status.eq.WAITLIST,status.eq.waitlist'),
          ])
          if ((o.count ?? 0) === 0 && (p.count ?? 0) === 0) {
            stopAlarm()
            newOrderAlertRef.current = null
            setNewOrderAlert(null)
          }
        } catch {
          /* ignore */
        }
      })()
    }
    return () => {
      delete (window as any).stopReservationAlarm
    }
  }, [tenant, stopAlarm])

  useEffect(() => {
    if (demoViewOnly) {
      try {
        sessionStorage.setItem(SESSION_KEY, 'true')
      } catch { /* ignore */ }
      setSoundActivated(true)
      setShowSoundActivation(false)
      return
    }
    let ok = false
    try {
      ok = sessionStorage.getItem(SESSION_KEY) === 'true'
    } catch { /* ignore */ }
    setSoundActivated(ok)
    setShowSoundActivation(!ok)
  }, [demoViewOnly, SESSION_KEY])

  // Poll elke 3s: alleen modules die aan staan (geen geheugen/CPU voor uitgeschakelde onderdelen).
  useEffect(() => {
    if (demoViewOnly || moduleFlagsLoading) return
    const pollOrders = tenantShouldPollWebshopNewOrders(effectiveAccess)
    const pollReserv =
      tenantShouldPollReservations(effectiveAccess) && kassaReservationsNavEnabled
    if (!pollOrders && !pollReserv) {
      setPendingReservCount(0)
      previousOrderIdsRef.current = []
      previousReservIdsRef.current = []
      previousPendingReservCountRef.current = null
      unacknowledgedNewReservIdsRef.current.clear()
      reservationAlarmLatchedRef.current = false
      setOnlineReservNavBlink(false)
      return
    }

    let isFirstOrderCheck = true
    let isFirstReservCheck = true
    let intervalId: ReturnType<typeof setInterval> | null = null
    const check = async () => {
      try {
        const ordersPromise = pollOrders
          ? supabase
              .from('orders')
              .select('id,order_number,total,status,order_type,payment_method,payment_status')
              .eq('tenant_slug', tenant)
              .eq('status', 'new')
              .order('created_at', { ascending: false })
              .limit(50)
          : Promise.resolve({ data: [] as { id: string; order_number?: string; total?: number; order_type?: string | null }[] })

        const reservPollPromise = pollReserv
          ? Promise.all([
              adminDb.select<{ id: string; status: string | null }[]>('reservations', {
                tenantSlug: tenant,
                select: 'id,status,created_at',
                order: { column: 'created_at', ascending: false },
                limit: 50,
              }),
              adminDb.select<{ id: string; status: string | null }[]>('reservations', {
                tenantSlug: tenant,
                select: 'id,status',
                in: { status: ['PENDING', 'WAITLIST', 'pending', 'waitlist'] },
              }),
            ])
          : Promise.resolve([
              { ok: true as const, data: [] as { id: string; status: string | null }[] },
              { ok: true as const, data: [] as { id: string; status: string | null }[] },
            ])

        const [{ data: orders }, reservPoll] = await Promise.all([ordersPromise, reservPollPromise])
        const [recentReservRes, pendingRowsRes] = reservPoll
        const idRows =
          pollReserv && recentReservRes.ok && Array.isArray(recentReservRes.data)
            ? recentReservRes.data
            : []
        const pendingRows =
          pollReserv && pendingRowsRes.ok && Array.isArray(pendingRowsRes.data)
            ? pendingRowsRes.data
            : []
        const list = orders || []
        /** Alleen webshop/kiosk `new`— kassa-POS schrijft direct `confirmed`; die mogen geen oranje alarm geven. */
        const webshopNewList = list.filter((o: { order_type?: string | null }) =>
          isWebshopChannelNewOrder(o),
        )
        const reservList = idRows || []
        const pendingAndWl = pollReserv ? pendingRows.length : 0
        if (pollReserv) setPendingReservCount(pendingAndWl)
        else setPendingReservCount(0)

        const prevPendingCnt = previousPendingReservCountRef.current
        if (pollReserv) previousPendingReservCountRef.current = pendingAndWl

        let newReservOnes: { id: string }[] = []

        // ── Orders: alleen webshop-kanaal (pickup / delivery / group) ──
        const currentOrderIds = pollOrders
          ? webshopNewList.map((o: { id: string }) => o.id)
          : []
        const prevOrderIds = previousOrderIdsRef.current
        if (pollOrders && !isFirstOrderCheck) {
          const newOrderOnes = webshopNewList.filter((o: { id: string }) => !prevOrderIds.includes(o.id))
          if (newOrderOnes.length > 0) {
            startAlarm()
            try {
              if ('Notification'in window && Notification.permission === 'granted') {
                new Notification(t('kassaApp.pushNewOrderTitle'), {
                  body: t('kassaApp.pushNewOrderBody').replace(
                    '{orderNumber}',
                    String(newOrderOnes[0].order_number),
                  ),
                  icon: '/favicon.ico',
                  requireInteraction: true,
                  tag: 'new-order',
                })
              }
            } catch {
              /* ignore */
            }
            const alert = buildKassaNewOrderAlert(newOrderOnes[0])
            newOrderAlertRef.current = alert
            setNewOrderAlert(alert)
          }
        } else if (pollOrders) {
          isFirstOrderCheck = false
          const startupAlert = resolveKassaStartupOrderAlert(webshopNewList)
          if (startupAlert) {
            startAlarm()
            newOrderAlertRef.current = startupAlert
            setNewOrderAlert(startupAlert)
          }
        }

        if (pollOrders) previousOrderIdsRef.current = currentOrderIds

        // ── Reserveringen: zelfde startAlarm, geen apart interval ──
        const currentReservIds = pollReserv
          ? reservList.map((r: { id: string }) => r.id)
          : []
        const prevReservIds = previousReservIdsRef.current
        if (pollReserv && !isFirstReservCheck) {
          newReservOnes = reservList.filter(
            (r: { id: string; status?: string | null }) =>
              !prevReservIds.includes(r.id) &&
              reservationStatusNeedsOwnerAlert(normalizeReservationStatus(r.status)),
          )
          if (newReservOnes.length > 0) {
            newReservOnes.forEach((r: { id: string }) => {
              unacknowledgedNewReservIdsRef.current.add(r.id)
            })
            syncReservNavBlinkFromUnack()
            startAlarm()
            try {
              if ('Notification'in window && Notification.permission === 'granted') {
                new Notification(t('kassaApp.pushNewReservationTitle'), {
                  body: t('kassaApp.pushNewReservationBody'),
                  icon: '/favicon.ico',
                  requireInteraction: true,
                  tag: 'new-reservation',
                })
              }
            } catch {
              /* ignore */
            }
            const alert = { id: newReservOnes[0].id }
            newReservAlertRef.current = alert
            setNewReservAlert(alert)
          }
          previousReservIdsRef.current = currentReservIds
        } else if (pollReserv) {
          isFirstReservCheck = false
          const recentCutoffMs = Date.now() - 15 * 60 * 1000
          const baselineIds: string[] = []
          for (const r of reservList as { id: string; status?: string | null; created_at?: string }[]) {
            const createdMs = r.created_at ? new Date(r.created_at).getTime() : 0
            const isRecent = createdMs >= recentCutoffMs
            if (isRecent && reservationStatusNeedsOwnerAlert(normalizeReservationStatus(r.status))) {
              unacknowledgedNewReservIdsRef.current.add(r.id)
            }
            if (!isRecent) baselineIds.push(r.id)
          }
          previousReservIdsRef.current = baselineIds
          syncReservNavBlinkFromUnack()
        }

        if (pollReserv && prevPendingCnt !== null && pendingAndWl > prevPendingCnt) {
          const newest = reservList.find((r: { status?: string | null }) =>
            reservationStatusNeedsOwnerAlert(normalizeReservationStatus(r.status)),
          )
          if (newest?.id) unacknowledgedNewReservIdsRef.current.add(newest.id)
          syncReservNavBlinkFromUnack()
        }

        // ── Alarm aan/uit: alleen webshop `new`OF reservering-alarm ──
        const needOrderAlarm = pollOrders && webshopNewList.length > 0
        const needReservAlarm =
          pollReserv && unacknowledgedNewReservIdsRef.current.size > 0
        if (needOrderAlarm || needReservAlarm) {
          if (!alarmIntervalRef.current) startAlarm()
        } else {
          if (alarmIntervalRef.current) {
            stopAlarm()
            newOrderAlertRef.current = null
            setNewOrderAlert(null)
          }
          newReservAlertRef.current = null
          setNewReservAlert(null)
        }
      } catch {
        /* ignore */
      }
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (intervalId !== null) {
          clearInterval(intervalId)
          intervalId = null
        }
      } else {
        void check()
        if (intervalId === null) {
          intervalId = setInterval(() => {
            void check()
          }, 3000)
        }
      }
    }
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      void check()
      intervalId = setInterval(() => {
        void check()
      }, 3000)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      if (intervalId !== null) clearInterval(intervalId)
      previousPendingReservCountRef.current = null
      unacknowledgedNewReservIdsRef.current.clear()
      reservationAlarmLatchedRef.current = false
      setOnlineReservNavBlink(false)
    }
  }, [
    tenant,
    startAlarm,
    stopAlarm,
    syncReservNavBlinkFromUnack,
    demoViewOnly,
    moduleFlagsLoading,
    effectiveAccess,
    kassaReservationsNavEnabled,
    t,
  ])

  // Menu
  const [categories, setCategories] = useState<MenuCategory[]>([])
  const [products, setProducts] = useState<MenuProduct[]>([])
  const [selectedCategory, setSelectedCategory] = useState<MenuCategory | null>(null)
  const [menuLoading, setMenuLoading] = useState(true)
  const [productsWithOptions, setProductsWithOptions] = useState<string[]>([])
  const productIdsWithOptionsSet = useMemo(
    () => new Set(productsWithOptions),
    [productsWithOptions],
  )
  /** Batch geladen bij loadMenu; fallback naar getOptionsForProduct bij miss/leeg+link. */
  const optionsByProductIdRef = useRef<Record<string, ProductOption[]>>({})

  const KASSA_MENU_GRID_GAP_PX = kassaActiveChromeTokens.menuGridGapPx
  const KASSA_MENU_VISIBLE_ROWS = kassaActiveChromeTokens.menuVisibleRows
  const KASSA_MENU_TILE_HEIGHT_BOOST = kassaActiveChromeTokens.menuTileHeightBoost
  /**
   * SXGA gebruikt deze waarde niet meer (inhoud‑rij); argument blijft voor API-compat.
   */
  const KASSA_MENU_SQUARE_MONITOR_MAX_TILE_H_TO_CELL_W = 1.42

  function estimateKassaMenuGridInnerWidthPx(): number {
    if (typeof window === 'undefined') return 560
    const vv = window.visualViewport
    const iw = Math.floor(
      vv?.width != null && vv.width > 0 ? vv.width : window.innerWidth,
    )
    const profile = readKassaViewportChromeProfileFromWindow()
    const sidebarPx = estimateKassaSidebarWidthPxForInnerWidth(profile, iw)
    const horizontalPadGuess = 32
    return Math.max(200, iw - sidebarPx - horizontalPadGuess)
  }

  function computeInitialKassaMenuRowPx(): number {
    if (typeof window === 'undefined') return Math.floor(180 * KASSA_MENU_TILE_HEIGHT_BOOST)
    const vh = window.visualViewport?.height ?? window.innerHeight
    const overhead = 68 + 56
    const innerApprox = Math.max(0, vh - overhead - 48)
    let row =
      ((innerApprox - (KASSA_MENU_VISIBLE_ROWS - 1) * KASSA_MENU_GRID_GAP_PX) / KASSA_MENU_VISIBLE_ROWS) *
      KASSA_MENU_TILE_HEIGHT_BOOST
    row = Math.max(120, Math.floor(row))
    return applyKassaMenuSquareMonitorTileRowCap(
      row,
      estimateKassaMenuGridInnerWidthPx(),
      KASSA_MENU_GRID_GAP_PX,
      KASSA_MENU_SQUARE_MONITOR_MAX_TILE_H_TO_CELL_W,
      Math.max(
        1,
        Math.floor(
          window.visualViewport?.width != null && window.visualViewport.width > 0
            ? window.visualViewport.width
            : window.innerWidth,
        ),
      ),
    )
  }

  /** Menu-paneel: responsieve kolommen × N rijen; rijhoogte = f(scrollport), ~3 rijen “doel” = hogere tegels. */
  const kassaMenuScrollRef = useRef<HTMLDivElement>(null)
  /** Ghost-tap naar nieuwe DOM onder vinger blokkeren (geen tijdvenster: ~2 frames pointer-events uit). */
  const kassaProductGridRef = useRef<HTMLDivElement>(null)
  const kassaCategoryGridRef = useRef<HTMLDivElement>(null)
  const kassaCategoryStripRef = useRef<HTMLDivElement>(null)
  const kassaCategoryStripBarRef = useRef<HTMLDivElement>(null)
  const kassaCategoryStripReservePxRef = useRef(KASSA_CATEGORY_STRIP_LAYOUT_RESERVE_PX_FALLBACK)
  /** Vorige gekozen categorie-id; null = nog nooit naar producten geweest. */
  const kassaPrevSelectedCategoryIdRef = useRef<string | null>(null)

  const [kassaMenuRowPx, setKassaMenuRowPx] = useState(computeInitialKassaMenuRowPx)

  /** Na swap categorie⇄product: kort géén pointers op de verse grid (zelfde coörd = ghost tik). */
  useLayoutEffect(() => {
    if (typeof window === 'undefined') return undefined

    const currentId =
      selectedCategory?.id !== undefined && selectedCategory?.id !== null
        ? String(selectedCategory.id)
        : null
    const prevId = kassaPrevSelectedCategoryIdRef.current

    let peelEl: HTMLElement | null = null
    if (currentId !== null) {
      peelEl = kassaProductGridRef.current
    } else if (prevId !== null) {
      peelEl = kassaCategoryGridRef.current
    }
    kassaPrevSelectedCategoryIdRef.current = currentId

    if (!peelEl) return undefined

    peelEl.style.pointerEvents = 'none'
    let rafInner = 0
    const rafOuter = window.requestAnimationFrame(() => {
      rafInner = window.requestAnimationFrame(() => {
        peelEl!.style.pointerEvents = ''
      })
    })

    return () => {
      window.cancelAnimationFrame(rafOuter)
      window.cancelAnimationFrame(rafInner)
      peelEl.style.pointerEvents = ''
    }
  }, [selectedCategory])

  useLayoutEffect(() => {
    if (!selectedCategory?.id || !kassaCategoryStripRef.current) return
    const chip = kassaCategoryStripRef.current.querySelector(
      `[data-kassa-strip-category-id="${String(selectedCategory.id)}"]`,
    )
    if (chip && 'scrollIntoView'in chip) {
      chip.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth'})
    }
  }, [selectedCategory?.id])

  const [showReservations, setShowReservations] = useState(false)
  const [pendingReservCount, setPendingReservCount] = useState(0)

  useEffect(() => {
    if (showReservations) acknowledgeOnlineReservationsNav()
  }, [showReservations, acknowledgeOnlineReservationsNav])
  const [showFloorPlan, setShowFloorPlan] = useState(false)
  const [showTablePicker, setShowTablePicker] = useState(false)
  /** Verkoop / Binnen / Terras — los van besteltype (Ter plaatse); accent alleen na tik. */
  const [kassaZoneTab, setKassaZoneTab] = useState<'sales' |  'inside' |  'terrace'| null>(null)
  /** The Lagoon: zone- en bestelknoppen schuiven over de mand. Standaard dicht, mand begint bovenaan. */
  const [lagoonSidebarToolsOpen, setLagoonSidebarToolsOpen] = useState(false)
  /** 15″ breedbeeld: zelfde slide als The Lagoon — meer mandruimte, standaard dicht. */
  const [kassaWide15SidebarToolsOpen, setKassaWide15SidebarToolsOpen] = useState(false)
  const [pickerBrowseZone, setPickerBrowseZone] = useState<FloorPlanZone>(FLOOR_PLAN_ZONE_INSIDE)
  const [dineInFloorZone, setDineInFloorZone] = useState<FloorPlanZone>(FLOOR_PLAN_ZONE_INSIDE)
  const [kassaTablesByZone, setKassaTablesByZone] = useState<Record<FloorPlanZone, FloorPlanTable[]>>({
    inside: [],
    terrace: [],
  })
  /** Tijdens plattegrond-upsert: poll/realtime mag geen kortere DB-snapshot over optimistische tafels zetten. */
  const floorPlanTablesPersistInflightRef = useRef<Partial<Record<FloorPlanZone, number>>>({})
  /** Laatste open-manden snapshot — plattegrond-sync mag geen verouderde «bezet» uit DB terugzetten. */
  const tableOrdersRef = useRef<Record<string, CartItem[]>>({})
  /** Tafelmand net gecommit — blijft leidend tot Supabase-persist klaar is (server poll mag mand niet leegtrekken). */
  const pendingTableOrderLinesRef = useRef<Record<string, CartItem[]>>({})
  /** Tafel onder afrekenen: sync mag geen open DB-mand terugzetten tot delete bevestigd (gen > ack). */
  const tableClearSuppressGenRef = useRef<Record<string, number>>({})
  const tableClearAckGenRef = useRef<Record<string, number>>({})
  const tableClearSeqRef = useRef(0)

  const applyKassaFloorPlanTablesPayload = useCallback((zone: FloorPlanZone, raw: unknown): boolean => {
    const parsed = parseFloorPlanTablesJson(raw)
    if (parsed === null) return false
    const openNums = displayNumbersWithOpenOrdersInZone(tableOrdersRef.current, zone)
    const fixed = reconcileFloorPlanTablesWithOpenOrders(sanitizeFloorPlanTables(parsed), openNums)
    setKassaTablesByZone((prev) => {
      const prevZone = prev[zone]
      const inflight = floorPlanTablesPersistInflightRef.current[zone] ?? 0
      if (inflight > 0 && fixed.length < prevZone.length) {
        const prevIds = new Set(prevZone.map((t) => t.id))
        if (fixed.every((t) => prevIds.has(t.id))) {
          return prev
        }
      }
      return { ...prev, [zone]: fixed }
    })
    return true
  }, [tenant])

  const [kassaStoolsByZone, setKassaStoolsByZone] = useState<
    Record<FloorPlanZone, { stoolNumber: string; segmentId: string }[]>
  >({
    inside: [],
    terrace: [],
  })

  const [tenantInfo, setTenantInfo] = useState<TenantSettings | null>(null)
  /** Waarheid uit `/api/kassa/staff-clock` (niet alleen client-cache tenant_settings). */
  const [kassaStaffClockEnabled, setKassaStaffClockEnabled] = useState(false)

  useEffect(() => {
    cache.invalidate(cacheKey('tenant_settings', tenant))
    getTenantSettings(tenant)
      .then((s) => {
        setTenantInfo(s)
        if (s?.kassa_staff_clock_enabled) setKassaStaffClockEnabled(true)
      })
      .catch(() => {
        /* offline: geen cache — volgende online load */
      })
  }, [tenant])

  /** Zie Admin › Kassa-terminal (`kassa_floor_plan_enabled`). `undefined`= aan (backward compatible). */
  const kassaFloorPlanEnabled = tenantInfo?.kassa_floor_plan_enabled ?? true
  /** Tabs op naam + op rekening v2 (tenant_settings; default uit). */
  const kassaNameAccountV2 = tenantInfo?.kassa_name_account_v2 === true

  const lagoonKassaMenuPinRequiredFlag = useMemo(
    () =>
      lagoonKassaMenuPinRequired(tenant, {
        settingsTenantSlug: tenantInfo?.tenant_slug,
        businessName: tenantInfo?.business_name,
      }),
    [tenant, tenantInfo?.tenant_slug, tenantInfo?.business_name],
  )

  const lagoonPinTenantSlug = useMemo(
    () => resolveLagoonPinTenantSlug(tenant, tenantInfo?.tenant_slug),
    [tenant, tenantInfo?.tenant_slug],
  )
  const kassaJetonEnabled = tenantInfo?.kassa_jeton_enabled === true
  const kassaJetonQuickSuccess = isKassaJetonQuickSuccessFlowTenant(tenant, tenantInfo)
  const kassaLanPrintEnabled = tenantInfo?.kassa_lan_print_enabled === true
  const kassaCloudPrintEnabled = tenantInfo?.kassa_cloud_print_enabled === true
  const kassaThermalPrintDisabled = isKassaThermalPrintDisabled(tenantInfo)
  const printAgentSendContext = useMemo((): VysionPrintAgentSendContext => {
    return {
      lanPrintEnabled: kassaLanPrintEnabled,
      cloudPrintEnabled: kassaCloudPrintEnabled,
      tenantSlug: tenant,
      tenantDefaultHost: tenantInfo?.kassa_lan_print_host ?? null,
    }
  }, [kassaLanPrintEnabled, kassaCloudPrintEnabled, tenant, tenantInfo?.kassa_lan_print_host])
  const [lanPrintHostDraft, setLanPrintHostDraft] = useState('')
  const [lanPrintHostSavedFlash, setLanPrintHostSavedFlash] = useState(false)
  const [lanPrintSetupPanelOpen, setLanPrintSetupPanelOpen] = useState(false)
  const [lanPrintHostConfigured, setLanPrintHostConfigured] = useState(false)
  useEffect(() => {
    if (!kassaLanPrintEnabled) return
    const stored = readLanPrintHostForTenant(tenant)
    if (stored) setLanPrintHostDraft(stored)
    else if (tenantInfo?.kassa_lan_print_host) {
      setLanPrintHostDraft(String(tenantInfo.kassa_lan_print_host))
    }
  }, [kassaLanPrintEnabled, tenant, tenantInfo?.kassa_lan_print_host])
  useEffect(() => {
    if (!kassaLanPrintEnabled) {
      setLanPrintSetupPanelOpen(false)
      setLanPrintHostConfigured(false)
      return
    }
    const stored = readLanPrintHostForTenant(tenant)
    if (stored) {
      setLanPrintHostConfigured(true)
      setLanPrintSetupPanelOpen(false)
      return
    }
    setLanPrintHostConfigured(false)
    let cancelled = false
    void probeLocalVysionPrintAgent().then((localOk) => {
      if (cancelled) return
      setLanPrintSetupPanelOpen(!localOk)
    })
    return () => {
      cancelled = true
    }
  }, [kassaLanPrintEnabled, tenant])
  const kassaJetonDenoms = useMemo(
    () =>
      normalizeKassaJetonDenominations(
        tenantInfo?.kassa_jeton_black_cents,
        tenantInfo?.kassa_jeton_white_cents,
      ),
    [tenantInfo?.kassa_jeton_black_cents, tenantInfo?.kassa_jeton_white_cents],
  )
  const [showJetonPaymentModal, setShowJetonPaymentModal] = useState(false)
  const [kassaJetonSalePoint, setKassaJetonSalePoint] =
    useState<KassaJetonSalePoint>('bar')
  const klantschermEnabled = tenantInfo?.klantscherm_enabled === true

  useEffect(() => {
    if (kassaNameAccountV2) prefetchKassaNameTabs(tenant)
  }, [kassaNameAccountV2, tenant])

  /** Standaard BTW-bon. Alleen aan via tenant_settings.kassa_footer_drawer_button. */
  const kassaFooterDrawerButton = kassaShowsDrawerInsteadOfBtwBon(tenantInfo)

  const tenantDefaultBtw = useMemo(
    () => resolveTenantBtwPercentage(tenant, tenantInfo?.btw_percentage, 6),
    [tenant, tenantInfo?.btw_percentage],
  )
  const tenantCountry = inferVatJurisdictionCountry(
    tenantInfo?.country,
    tenantInfo?.btw_number,
    tenantDefaultBtw,
  )
  const categoryVatLookup = useMemo(
    () => buildCategoryVatLookupForJurisdiction(categories, tenantCountry),
    [categories, tenantCountry],
  )
  const productCategoryById = useMemo(() => buildProductCategoryLookup(products), [products])
  const checkoutVatMode = normalizeKassaCheckoutVatMode(tenantInfo?.kassa_checkout_vat_mode)
  const checkoutVatRates = useMemo(() => {
    if (lagoonForcesUniformVat21(tenant)) {
      return {
        dineIn: THE_LAGOON_UNIFORM_VAT_PERCENT,
        offPremise: THE_LAGOON_UNIFORM_VAT_PERCENT,
      }
    }
    return dineInAndOffPremiseVatRates(tenantDefaultBtw, tenantCountry)
  }, [tenant, tenantDefaultBtw, tenantCountry])
  const openPaymentFlow = useCallback(() => {
    if (kassaJetonEnabled && kassaJetonSalePoint === 'bar') {
      setShowJetonPaymentModal(true)
      return
    }
    setShowPaymentModal(true)
  }, [kassaJetonEnabled, kassaJetonSalePoint])

  useEffect(() => {
    if (!kassaJetonEnabled) return
    setKassaJetonSalePoint(readKassaJetonSalePoint(tenant))
  }, [tenant, kassaJetonEnabled])

  const requestCheckout = useCallback(() => {
    if (payInFlightRef.current) return
    if (lagoonNameGateRef.current()) return
    setTicketDiscountOn(false)
    scheduleKassaTapSound(playCheckout)
    if (checkoutVatMode === 'dine_in') {
      commitOrderType('DINE_IN')
      openPaymentFlow()
      return
    }
    if (checkoutVatMode === 'takeaway') {
      commitOrderType('TAKEAWAY')
      openPaymentFlow()
      return
    }
    if (checkoutVatMode === 'choose' && checkoutVatRates.dineIn !== checkoutVatRates.offPremise) {
      setShowCheckoutVatModal(true)
      return
    }
    openPaymentFlow()
  }, [checkoutVatMode, checkoutVatRates, playCheckout, openPaymentFlow, commitOrderType])
  const resolveCartLineVat = useCallback(
    (line: CartItem) =>
      resolveVatPercentForCartLine(
        line.product,
        categoryVatLookup,
        tenantDefaultBtw,
        orderType,
        productCategoryById,
        tenantCountry,
        line.choices,
        tenant,
      ),
    [categoryVatLookup, tenant, tenantDefaultBtw, orderType, productCategoryById, tenantCountry],
  )

  useEffect(() => {
    if (!kassaFloorPlanEnabled && showFloorPlan) setShowFloorPlan(false)
  }, [kassaFloorPlanEnabled, showFloorPlan])

  // Openstaande bestellingen per tafel: { "1": CartItem[], "2": CartItem[], ... }
  const [tableOrders, setTableOrders] = useState<Record<string, CartItem[]>>({})

  useEffect(() => {
    tableOrdersRef.current = tableOrders
  }, [tableOrders])

  const persistTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  /** Één persist tegelijk per tafel-slot: voorkomt dat DELETE/INSERT door elkaar lopen (keuken ziet dan niets). */
  const openOrderPersistChainRef = useRef<Record<string, Promise<void>>>({})
  /** Slots met lopende Supabase-persist — merge mag die kort lokaal houden. */
  const openOrderPersistInflightRef = useRef<Set<string>>(new Set())

  const syncFloorPlanStatusesFromOpenOrders = useCallback(
    (ordersMap: Record<string, CartItem[]>) => {
      setKassaTablesByZone((prev) => {
        let next: Record<FloorPlanZone, FloorPlanTable[]> | null = null
        for (const zone of KASSA_FLOOR_ZONES) {
          const zoneTables = prev[zone]
          if (!zoneTables.length) continue
          const openNums = displayNumbersWithOpenOrdersInZone(ordersMap, zone)
          const reconciled = reconcileFloorPlanTablesWithOpenOrders(zoneTables, openNums)
          const changed = reconciled.some(
            (t, i) =>
              t.status !== zoneTables[i]?.status ||
              String(t.number) !== String(zoneTables[i]?.number),
          )
          if (!changed) continue
          if (!next) next = { ...prev }
          next[zone] = reconciled
          void adminDb.upsert(
            'floor_plan_tables',
            { tenant_slug: tenant, plan_zone: zone, data: reconciled } as any,
            { tenantSlug: tenant, onConflict: 'tenant_slug,plan_zone'},
          )
        }
        return next ?? prev
      })
    },
    [tenant],
  )

  const applyOpenOrdersFromServerRows = useCallback((rows: OpenTableOrderRow[] | null) => {
    if (rows === null) {
      return
    }
    const fromServer = filterServerOpenTableSlotsAwaitingDbClear(
      buildOpenTableOrdersMapFromRows(rows),
      tableClearSuppressGenRef.current,
      tableClearAckGenRef.current,
    )
    const hydratedFromServer: Record<string, CartItem[]> = {}
    for (const [slot, lines] of Object.entries(fromServer)) {
      hydratedFromServer[slot] = hydrateKassaCartItemsFromCatalog(lines, products)
    }
    const pendingCommitted = pendingTableOrderLinesRef.current
    const pendingLocal = new Set<string>([
      ...Object.keys(persistTimersRef.current),
      ...openOrderPersistInflightRef.current,
      ...Object.keys(pendingCommitted),
    ])
    setTableOrders((prev) => {
      const merged = mergeOpenTableOrdersServerWithPendingLocal(
        prev,
        hydratedFromServer,
        pendingLocal,
        pendingCommitted,
      )
      queueMicrotask(() => {
        syncFloorPlanStatusesFromOpenOrders(merged)
        for (const [slotKey, lines] of Object.entries(merged)) {
          if (lines.length > 0) {
            seedBarBonWatermarkFromTableLines(tenant, slotKey, lines)
          }
        }
      })
      return merged
    })
  }, [tenant, syncFloorPlanStatusesFromOpenOrders, products])

  useEffect(() => {
    return () => {
      const snapshot = { ...persistTimersRef.current }
      for (const k of Object.keys(snapshot)) {
        clearTimeout(snapshot[k])
      }
      persistTimersRef.current = {}
    }
  }, [])

  useLayoutEffect(() => {
    let rafId = 0

    const measure = () => {
      try {
        setKassaViewportProfileId(readKassaViewportProfileIdFromWindow())
      } catch {
        /* profile sync bij resize */
      }
      cancelAnimationFrame(rafId)
      const el = kassaMenuScrollRef.current
      if (!el || typeof ResizeObserver === 'undefined') return

      rafId = requestAnimationFrame(() => {
        const st = getComputedStyle(el)
        const pt = parseFloat(st.paddingTop) || 0
        const pb = parseFloat(st.paddingBottom) || 0
        const pl = parseFloat(st.paddingLeft) || 0
        const pr = parseFloat(st.paddingRight) || 0
        const innerH = el.clientHeight - pt - pb
        const stripBar = kassaCategoryStripBarRef.current
        if (stripBar && stripBar.offsetHeight > 0) {
          kassaCategoryStripReservePxRef.current = stripBar.offsetHeight
        }
        const categoryStripReservePx =
          categories.length > 0 && !selectedCategory
            ? kassaCategoryStripReservePxRef.current
            : 0
        const menuScrollInnerH = Math.max(0, innerH - categoryStripReservePx)
        const menuGridGapPxForRow =
          kassa15InchLayoutChrome && !kassaSxgaDenseTiles ? 8 : KASSA_MENU_GRID_GAP_PX
        const gridInnerW = Math.max(0, el.clientWidth - pl - pr)
        const vpWsrc =
          window.visualViewport?.width != null && window.visualViewport.width > 0
            ? window.visualViewport.width
            : window.innerWidth
        const viewportW = Math.max(1, Math.floor(vpWsrc))
        const fallback = computeInitialKassaMenuRowPx()
        if (menuScrollInnerH <= 0) {
          setKassaMenuRowPx((prev) => (prev === fallback ? prev : fallback))
          return
        }
        let rowH =
          ((menuScrollInnerH - (KASSA_MENU_VISIBLE_ROWS - 1) * menuGridGapPxForRow) / KASSA_MENU_VISIBLE_ROWS) *
          KASSA_MENU_TILE_HEIGHT_BOOST
        rowH = Math.max(108, Math.floor(rowH))
        const next = applyKassaMenuSquareMonitorTileRowCap(
          rowH,
          gridInnerW,
          menuGridGapPxForRow,
          KASSA_MENU_SQUARE_MONITOR_MAX_TILE_H_TO_CELL_W,
          viewportW,
        )
        setKassaMenuRowPx((prev) => (prev === next ? prev : next))
      })
    }

    measure()
    let ro: ResizeObserver | undefined
    if (typeof ResizeObserver !== 'undefined' && kassaMenuScrollRef.current) {
      ro = new ResizeObserver(measure)
      ro.observe(kassaMenuScrollRef.current)
    }
    const onLayoutSignal = () => measure()
    window.addEventListener('resize', onLayoutSignal)
    window.visualViewport?.addEventListener?.('resize', onLayoutSignal)
    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', onLayoutSignal)
      window.visualViewport?.removeEventListener?.('resize', onLayoutSignal)
      ro?.disconnect()
    }
  }, [
    selectedCategory,
    categories.length,
    menuLoading,
    kassaSxgaDenseTiles,
    kassa15InchLayoutChrome,
    kassaViewportProfileId,
    kassaActiveChromeTokens.menuGridGapPx,
    kassaActiveChromeTokens.menuTileHeightBoost,
    kassaActiveChromeTokens.menuVisibleRows,
  ])

  // Laad tafels + barkrukken + openstaande bestellingen (Supabase)

  useEffect(() => {
    if (kassaFloorPlanEnabled) {
      void (async () => {
        for (const zone of KASSA_FLOOR_ZONES) {
          const adminRes = await adminDb.select<{ data?: unknown } | null>('floor_plan_tables', {
            tenantSlug: tenant,
            select: 'data',
            match: { plan_zone: zone },
            single: 'maybe',
          })
          let merged = false
          if (adminRes.ok) {
            const row = adminRes.data as { data?: unknown } | null | undefined
            if (row == null) merged = applyKassaFloorPlanTablesPayload(zone, [])
            else merged = applyKassaFloorPlanTablesPayload(zone, row.data)
          }
          if (!merged) {
            const { data, error } = await supabase
              .from('floor_plan_tables')
              .select('data')
              .eq('tenant_slug', tenant)
              .eq('plan_zone', zone)
              .maybeSingle()
            if (!error) {
              if (data == null) applyKassaFloorPlanTablesPayload(zone, [])
              else applyKassaFloorPlanTablesPayload(zone, data.data)
            }
          }
        }
      })()

      void (async () => {
        for (const zone of KASSA_FLOOR_ZONES) {
          const { data } = await supabase
            .from('floor_plan_decor')
            .select('data')
            .eq('tenant_slug', tenant)
            .eq('plan_zone', zone)
            .maybeSingle()
          if (data?.data == null) {
            setKassaStoolsByZone((p) => ({ ...p, [zone]: [] }))
          } else {
            setKassaStoolsByZone((p) => ({
              ...p,
              [zone]: stoolsFromFloorDecorPayload(data.data),
            }))
          }
        }
      })()
    }

    void fetchOpenTableOrdersForTenant(tenant).then(applyOpenOrdersFromServerRows)
    // Geen localStorage vóór server: voorkomt spook-tafels die niet in Supabase staan.
    // Geen showTablePicker hier: die toggle triggert bij openen plattegrond en overschreef
    // tableOrders met een lege DB-snapshot vóór persist klaar was.
  }, [
    tenant,
    kassaFloorPlanEnabled,
    applyOpenOrdersFromServerRows,
    applyKassaFloorPlanTablesPayload,
  ])

  // ── Realtime sync: tafelstatus tussen apparaten ───────────────────────────
  useEffect(() => {
    if (!kassaFloorPlanEnabled) return

    const refetchAllFloorPlanTables = () => {
      void (async () => {
        for (const zone of KASSA_FLOOR_ZONES) {
          const adminRes = await adminDb.select<{ data?: unknown } | null>('floor_plan_tables', {
            tenantSlug: tenant,
            select: 'data',
            match: { plan_zone: zone },
            single: 'maybe',
          })
          let merged = false
          if (adminRes.ok) {
            const row = adminRes.data as { data?: unknown } | null | undefined
            if (row == null) merged = applyKassaFloorPlanTablesPayload(zone, [])
            else merged = applyKassaFloorPlanTablesPayload(zone, row.data)
          }
          if (!merged) {
            const { data, error } = await supabase
              .from('floor_plan_tables')
              .select('data')
              .eq('tenant_slug', tenant)
              .eq('plan_zone', zone)
              .maybeSingle()
            if (!error) {
              if (data == null) applyKassaFloorPlanTablesPayload(zone, [])
              else applyKassaFloorPlanTablesPayload(zone, data.data)
            }
          }
        }
      })()
    }

    const tableChannel = supabase
      .channel(`kassa_fpt_${tenant}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'floor_plan_tables', filter: `tenant_slug=eq.${tenant}`},
        (payload: {
          eventType?: string
          new?: { data?: unknown; plan_zone?: string }
          old?: { plan_zone?: string }
        }) => {
          const applyZone = floorPlanZoneFromRealtimePayload(payload)
          if (!applyZone) {
            refetchAllFloorPlanTables()
            return
          }
          if (payload.eventType === 'DELETE') {
            void applyKassaFloorPlanTablesPayload(applyZone, [])
            return
          }
          const row = payload.new
          if (!row) {
            refetchAllFloorPlanTables()
            return
          }
          void applyKassaFloorPlanTablesPayload(applyZone, row.data)
        },
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(tableChannel).catch(() => {})
    }
  }, [tenant, kassaFloorPlanEnabled, applyKassaFloorPlanTablesPayload])

  // ── Realtime sync: plattegrond-decor / barkrukken ─────────────────────────
  useEffect(() => {
    if (!kassaFloorPlanEnabled) return

    const refetchAllFloorDecor = () => {
      void (async () => {
        for (const zone of KASSA_FLOOR_ZONES) {
          const { data } = await supabase
            .from('floor_plan_decor')
            .select('data')
            .eq('tenant_slug', tenant)
            .eq('plan_zone', zone)
            .maybeSingle()
          if (data?.data == null) {
            setKassaStoolsByZone((p) => ({ ...p, [zone]: [] }))
          } else {
            setKassaStoolsByZone((p) => ({
              ...p,
              [zone]: stoolsFromFloorDecorPayload(data.data),
            }))
          }
        }
      })()
    }

    const decorChannel = supabase
      .channel(`kassa_decor_${tenant}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'floor_plan_decor',
          filter: `tenant_slug=eq.${tenant}`,
        },
        (
          payload: {
            eventType?: string
            new?: { data?: unknown; plan_zone?: string }
            old?: { plan_zone?: string }
          },
        ) => {
          const zone = floorPlanZoneFromRealtimePayload(payload)
          if (!zone) {
            refetchAllFloorDecor()
            return
          }
          if (payload.eventType === 'DELETE') {
            setKassaStoolsByZone((prev) => ({ ...prev, [zone]: [] }))
            return
          }
          const row = payload.new
          if (row?.data == null) {
            setKassaStoolsByZone((prev) => ({ ...prev, [zone]: [] }))
            return
          }
          setKassaStoolsByZone((prev) => ({
            ...prev,
            [zone]: stoolsFromFloorDecorPayload(row.data),
          }))
        },
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(decorChannel).catch(() => {})
    }
  }, [tenant, kassaFloorPlanEnabled])

  // ── Realtime sync: open bestellingen per tafel tussen apparaten ───────────
  useEffect(() => {
    const ordersChannel = supabase
      .channel(`kassa_open_orders_${tenant}`)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'orders', filter: `tenant_slug=eq.${tenant}`},
        (payload) => {
          const change = payload as unknown as { new?: OpenTableOrderRow; old?: OpenTableOrderRow }
          const row = change.new?.status || change.new?.order_type ? change.new : change.old
          if (row && (row.status || row.order_type) && !isDineInOpenTableDraftRow(row)) return
          void fetchOpenTableOrdersForTenant(tenant).then(applyOpenOrdersFromServerRows)
        }
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(ordersChannel).catch(() => {})
    }
  }, [tenant, applyOpenOrdersFromServerRows])

  /** Als WebSockets/realtime op een werkstation vastzitten (firewall, slaapstand, print-kiosk),
   *  halen we tafels opnieuw binnen als het venster weer actief wordt. Geen vaste klok. */
  useEffect(() => {
    const pullOpenOrders = () => {
      void fetchOpenTableOrdersForTenant(tenant).then(applyOpenOrdersFromServerRows)
    }

    const pullFloorAndDecor = () => {
      void (async () => {
        for (const zone of KASSA_FLOOR_ZONES) {
          const adminRes = await adminDb.select<{ data?: unknown } | null>('floor_plan_tables', {
            tenantSlug: tenant,
            select: 'data',
            match: { plan_zone: zone },
            single: 'maybe',
          })
          let merged = false
          if (adminRes.ok) {
            const row = adminRes.data as { data?: unknown } | null | undefined
            if (row == null) merged = applyKassaFloorPlanTablesPayload(zone, [])
            else merged = applyKassaFloorPlanTablesPayload(zone, row.data)
          }
          if (!merged) {
            const { data, error } = await supabase
              .from('floor_plan_tables')
              .select('data')
              .eq('tenant_slug', tenant)
              .eq('plan_zone', zone)
              .maybeSingle()
            if (!error) {
              if (data == null) applyKassaFloorPlanTablesPayload(zone, [])
              else applyKassaFloorPlanTablesPayload(zone, data.data)
            }
          }
        }
      })()

      void (async () => {
        for (const zone of KASSA_FLOOR_ZONES) {
          const { data } = await supabase
            .from('floor_plan_decor')
            .select('data')
            .eq('tenant_slug', tenant)
            .eq('plan_zone', zone)
            .maybeSingle()
          if (data?.data == null) {
            setKassaStoolsByZone((p) => ({ ...p, [zone]: [] }))
          } else {
            setKassaStoolsByZone((p) => ({
              ...p,
              [zone]: stoolsFromFloorDecorPayload(data.data),
            }))
          }
        }
      })()
    }

    const pullAll = () => {
      if (kassaFloorPlanEnabled) pullFloorAndDecor()
      pullOpenOrders()
    }

    const onActive = () => {
      if (document.visibilityState !== 'visible') return
      pullAll()
    }

    document.addEventListener('visibilitychange', onActive)
    window.addEventListener('focus', onActive)

    return () => {
      document.removeEventListener('visibilitychange', onActive)
      window.removeEventListener('focus', onActive)
    }
  }, [tenant, kassaFloorPlanEnabled, applyOpenOrdersFromServerRows, applyKassaFloorPlanTablesPayload])

  const cancelPersistTimer = (slotKey: string) => {
    const timers = persistTimersRef.current
    const prev = timers[slotKey]
    if (prev) {
      clearTimeout(prev)
      delete timers[slotKey]
    }
  }

  const persistOpenOrderRowToSupabaseImpl = async (
    zone: FloorPlanZone,
    tblNr: string,
    items: CartItem[],
  ) => {
    const slotKey = tableOrderMapKey(zone, tblNr)
    if (
      items.length > 0 &&
      isTableSlotOpenOrderSyncSuppressed(
        slotKey,
        tableClearSuppressGenRef.current,
        tableClearAckGenRef.current,
      )
    ) {
      return
    }

    const openWhere = {
      tenant_slug: tenant,
      table_number: tblNr,
      status: 'open'as const,
      floor_plan_zone: zone,
    }
    const prepWhere = {
      tenant_slug: tenant,
      table_number: tblNr,
      status: 'preparing'as const,
      floor_plan_zone: zone,
    }

    const deleteOpenAndPreparing = async () => {
      const delOpen = await adminDb.delete('orders', openWhere, { tenantSlug: tenant })
      if (!delOpen.ok) console.warn('[kassa] open order delete failed:', delOpen.error)
      const delPrep = await adminDb.delete('orders', prepWhere, { tenantSlug: tenant })
      if (!delPrep.ok) console.warn('[kassa] preparing draft delete failed:', delPrep.error)
      const sel = await adminDb.select<
        { id: string; floor_plan_zone?: string | null; order_type?: string | null }[]
      >('orders', {
        tenantSlug: tenant,
        select: 'id,floor_plan_zone,order_type',
        match: { tenant_slug: tenant, table_number: tblNr },
        in: { status: ['open', 'preparing'] },
        limit: 20,
      })
      if (sel.ok && Array.isArray(sel.data)) {
        for (const row of sel.data) {
          if (String(row.order_type || '').toUpperCase() !== 'DINE_IN') continue
          if (normalizeFloorPlanZone(row.floor_plan_zone) !== zone) continue
          const del = await adminDb.delete('orders', { id: row.id, tenant_slug: tenant }, { tenantSlug: tenant })
          if (!del.ok) console.warn('[kassa] open order delete by id failed:', del.error)
        }
      }
    }

    if (items.length === 0) {
      const delays = [0, 450, 1_200]
      let lastErr: string | undefined
      for (const waitMs of delays) {
        if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs))
        await deleteOpenAndPreparing()
        const verify = await adminDb.select<{ id: string }[]>('orders', {
          tenantSlug: tenant,
          select: 'id',
          match: { tenant_slug: tenant, table_number: tblNr, floor_plan_zone: zone },
          in: { status: ['open', 'preparing'] },
          limit: 5,
        })
        const remaining =
          verify.ok && Array.isArray(verify.data) ? verify.data.length : 0
        if (remaining === 0) return
        lastErr = `open rows remaining: ${remaining}`
      }
      console.warn('[kassa] open order delete verify failed:', tblNr, zone, lastErr)
      throw new Error(lastErr || 'open_table_clear_failed')
    }

    let customerTableLabel = t('kassaReceipt.tableLabel').replace(/\{number\}/g, String(tblNr))
    if (zone === FLOOR_PLAN_ZONE_TERRACE) {
      customerTableLabel = `${customerTableLabel} (${t('kassaApp.floorZoneTerrace')})`
    }

    const rowPayload: Record<string, unknown> = {
      order_number: 0,
      status: 'open',
      payment_status: 'pending',
      order_type: 'DINE_IN',
      customer_name: customerTableLabel,
      customer_notes: customerTableLabel,
      table_number: tblNr,
      floor_plan_zone: zone,
      subtotal: 0,
      tax: 0,
      total: 0,
      items: items as unknown as Record<string, unknown>[],
    }

    const sel = await adminDb.select<{ id: string }[]>('orders', {
      tenantSlug: tenant,
      select: 'id',
      match: { tenant_slug: tenant, table_number: tblNr, floor_plan_zone: zone },
      in: { status: ['open', 'preparing'] },
      limit: 20,
      timeoutMs: 12_000,
    })
    const ids =
      sel.ok && Array.isArray(sel.data) ? sel.data.map((r) => r.id).filter(Boolean) : []

    if (ids.length === 1) {
      const up = await adminDb.update(
        'orders',
        rowPayload,
        { id: ids[0], tenant_slug: tenant },
        { tenantSlug: tenant, timeoutMs: 12_000 },
      )
      if (up.ok) return
      console.warn('[kassa] open order update failed, replace:', up.error)
    }

    await deleteOpenAndPreparing()

    for (let attempt = 0; attempt < 3; attempt++) {
      const insRes = await adminDb.insert('orders', rowPayload, {
        tenantSlug: tenant,
        timeoutMs: 12_000,
      })
      if (insRes.ok) return
      console.warn('[kassa] open order insert failed:', insRes.error)
      const errMsg = insRes.error || ''
      const uniqueOrConflict =
        insRes.status === 409 || /duplicate|unique|23505/i.test(errMsg)
      const retryable =
        attempt < 2 && (insRes.status === 0 || insRes.status >= 500 || uniqueOrConflict)
      if (!retryable) break
      await new Promise((r) => setTimeout(r, 650 * (attempt + 1)))
    }
  }

  const persistOpenOrderRowToSupabase = (
    zone: FloorPlanZone,
    tblNr: string,
    items: CartItem[],
  ): Promise<void> => {
    const slotKey = tableOrderMapKey(zone, tblNr)
    const prev = openOrderPersistChainRef.current[slotKey] ?? Promise.resolve()
    const next = prev
      .catch(() => {
        /* vorige persist faalde — nieuwe ronde tafel toch proberen */
      })
      .then(() => {
        openOrderPersistInflightRef.current.add(slotKey)
        return persistOpenOrderRowToSupabaseImpl(zone, tblNr, items)
      })
      .catch((err) => {
        console.warn('[kassa] open order persist:', err)
        if (items.length === 0) throw err
      })
      .finally(() => {
        openOrderPersistInflightRef.current.delete(slotKey)
        delete pendingTableOrderLinesRef.current[slotKey]
      })
    openOrderPersistChainRef.current[slotKey] = next
    return next
  }

  const beginTableSlotClearSuppress = (slotKey: string): number => {
    tableClearSeqRef.current += 1
    const gen = tableClearSeqRef.current
    tableClearSuppressGenRef.current[slotKey] = gen
    return gen
  }

  const ackTableSlotClearSuppress = (slotKey: string, gen: number) => {
    if (tableClearSuppressGenRef.current[slotKey] === gen) {
      tableClearAckGenRef.current[slotKey] = gen
    }
  }

  const schedulePersistOpenOrder = (zone: FloorPlanZone, tblNr: string, items: CartItem[]) => {
    const slotKey = tableOrderMapKey(zone, tblNr)
    cancelPersistTimer(slotKey)
    persistTimersRef.current[slotKey] = setTimeout(() => {
      delete persistTimersRef.current[slotKey]
      void persistOpenOrderRowToSupabase(zone, tblNr, items)
    }, 420)
  }

  const updateTableStatus = (tblNr: string, occupied: boolean, zone: FloorPlanZone) => {
    const nr = String(tblNr)
    const newStatus = occupied ? 'OCCUPIED': 'FREE'
    setKassaTablesByZone((prev) => {
      const zoneTables = prev[zone]
      if (!zoneTables.length) return prev
      const updatedTbls = zoneTables.map((t) =>
        String(t.number) === nr ? { ...t, status: newStatus } : t,
      )
      const prior = zoneTables.find((t) => String(t.number) === nr)
      if (prior?.status === newStatus && updatedTbls.every((t, i) => t.status === zoneTables[i]?.status)) {
        return prev
      }
      void adminDb.upsert(
        'floor_plan_tables',
        { tenant_slug: tenant, plan_zone: zone, data: updatedTbls } as any,
        { tenantSlug: tenant, onConflict: 'tenant_slug,plan_zone'},
      )
      return { ...prev, [zone]: updatedTbls }
    })
  }

  const saveCartToTable = (zone: FloorPlanZone, tblNr: string, items: CartItem[]) => {
    const slotKey = tableOrderMapKey(zone, tblNr)
    cancelPersistTimer(slotKey)
    if (items.length === 0) {
      try {
        removeBarBonWatermarkSlot(tenant, slotKey)
      } catch {
        /* storage mag tafel-sync niet breken */
      }
    }
    setTableOrders((prev) => {
      const updated = { ...prev, [slotKey]: items }
      return updated
    })
    updateTableStatus(tblNr, items.length > 0, zone)
    void persistOpenOrderRowToSupabase(zone, tblNr, items)
  }

  // Bevestiging popup voor tafel wisselen — verwijderd: geen manden verplaatsen tussen tafels.
  /** Na plattegrond «Afrekenen»: open betaalmodal zodra tafel geselecteerd is. */
  const openPaymentAfterFloorPlanSwitchRef = useRef(false)
  /** Automatische toog-delta (legacy hooks; geen «Naar tafel»-knoppen meer). */
  const barDeltaSlotInflightRef = useRef<Record<string, boolean>>({})
  const flushBarDeltaSlipRef = useRef<
    (
      zone: FloorPlanZone,
      tblNr: string,
      fullTableLines: CartItem[],
      opts?: { printKitchen?: boolean; printKassaSlip?: boolean },
    ) => void
  >(() => {})

  const switchToTable = (newTableNr: string) => {
    doSwitchToTable(newTableNr, pickerBrowseZone)
  }

  /** Karronde naar tafelmand (Supabase + ref sync); leegt altijd de rechter mand. Alleen parkOrder + table-switch-away. Zie kassa-table-park-flow.ts + .cursor/rules/kassa-park-to-table-sacred.mdc */
  const commitCartRoundToTable = (
    zone: FloorPlanZone,
    tblNr: string,
    itemsToPark: CartItem[],
  ) => {
    if (itemsToPark.length === 0) return
    const tbl = kassaTableDisplayNumber(tblNr)
    if (!tbl) return
    const slotKey = tableOrderMapKey(zone, tbl)
    const merged = mergeCartLinesForTable(tableOrdersRef.current[slotKey] || [], itemsToPark)
    const next: Record<string, CartItem[]> = { ...tableOrdersRef.current, [slotKey]: merged }
    tableOrdersRef.current = next
    pendingTableOrderLinesRef.current[slotKey] = merged
    cancelPersistTimer(slotKey)
    updateTableStatus(tbl, merged.length > 0, zone)
    flushSync(() => {
      setCart([])
      setTableOrders(next)
      setTableOrderLinesInSidebar(false)
    })
    queueMicrotask(() => syncFloorPlanStatusesFromOpenOrders(next))
    void persistOpenOrderRowToSupabase(zone, tbl, merged)
  }

  /**
   * Actieve tafel/zone wisselen.
   * - Eerst producten, dan tafel: mand blijft staan tot «Voeg toe aan tafel».
   * - Eerst tafel, dan producten: normaal tikken + parkeren.
   * - Wissel naar andere tafel met open kar: karronde naar vorige tafel (niet mee naar nieuwe tafel).
   */
  const doSwitchToTable = (newTableNr: string, zone: FloorPlanZone) => {
    setTicketDiscountOn(false)
    const oldZone = dineInFloorZone
    const oldTbl = kassaTableDisplayNumber(tableNumber)
    const newTbl = kassaTableDisplayNumber(newTableNr)

    const switchAction = resolveTableSwitchCartAction({
      oldTable: tableNumber,
      newTable: newTableNr,
      oldZone,
      newZone: zone,
      cartLineCount: cart.length,
    })

    if (switchAction === 'park_cart_on_previous_table') {
      const snap = snapshotCartItemsForAsyncPrint(
        cartRef.current.length > 0 ? cartRef.current : cart,
      )
      commitCartRoundToTable(oldZone, oldTbl, snap)
    } else if (switchAction === 'keep_cart_mark_table_occupied') {
      updateTableStatus(newTbl, tableHasOpenOrder(zone, newTbl, cart), zone)
    } else if (switchAction === 'reveal_table_lines_in_sidebar') {
      setTableOrderLinesInSidebar(true)
    }

    const newSlotKey = tableOrderMapKey(zone, newTbl)
    const parkedOnNewTable = tableOrdersRef.current[newSlotKey] ?? []
    if (parkedOnNewTable.length > 0) {
      seedBarBonWatermarkFromTableLines(tenant, newSlotKey, parkedOnNewTable)
    }

    setTableNumber(newTbl)
    setDineInFloorZone(zone)
    commitOrderType('DINE_IN')
    setShowTablePicker(false)
    setKassaZoneTab(null)
    if (openPaymentAfterFloorPlanSwitchRef.current) {
      openPaymentAfterFloorPlanSwitchRef.current = false
      setShowFloorPlan(false)
      requestCheckout()
    }
  }

  /** Karronde naar tafelmand + keuken/kassa-delta; tafel blijft geselecteerd (sync Supabase). */
  const parkOrder = (opts: { printKitchen: boolean; printKassaSlip: boolean }) => {
    const round = cartRef.current
    if (orderType !== 'DINE_IN' || !kassaTableDisplayNumber(tableNumber) || round.length === 0) return
    const zone = dineInFloorZone
    const tbl = kassaTableDisplayNumber(tableNumber)
    const itemsToPark = snapshotCartItemsForAsyncPrint(round)
    commitCartRoundToTable(zone, tbl, itemsToPark)
    const slotKey = tableOrderMapKey(zone, tbl)
    const fullTableAfterPark = tableOrdersRef.current[slotKey] ?? []
    void flushBarDeltaSlipRef.current(zone, tbl, fullTableAfterPark, opts)
  }

  // Betaling
  const paymentTerminals = useKassaCloudTerminals(tenant)
  const [showTerminalPayModal, setShowTerminalPayModal] = useState(false)
  const [terminalPayMethod, setTerminalPayMethod] = useState<'CARD' | 'BANCONTACT'>('CARD')
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [showCheckoutVatModal, setShowCheckoutVatModal] = useState(false)
  const [showSuccessModal, setShowSuccessModal] = useState(false)
  const [showSplitModal, setShowSplitModal] = useState(false)
  /** Blokkeer een tweede afrekenen tot de mand leeg is of de bon mislukt. */
  const payInFlightRef = useRef(false)
  const [payInFlight, setPayInFlight] = useState(false)
  const releasePayInFlight = useCallback(() => {
    payInFlightRef.current = false
    setPayInFlight(false)
  }, [])
  const lockPayInFlight = useCallback((): boolean => {
    if (payInFlightRef.current) return false
    payInFlightRef.current = true
    setPayInFlight(true)
    return true
  }, [])
  /** BroadcastChannel-sessie voor tweede scherm (klant); optioneel — geen impact zonder token */
  const [customerDisplayToken, setCustomerDisplayToken] = useState<string | null>(null)
  /** Klantscherm Bancontact-QR alleen na keuze kaart/Bancontact (niet contant). */
  const [customerDisplayShowQr, setCustomerDisplayShowQr] = useState(false)
  const [klantschermQrPayAlert, setKlantschermQrPayAlert] = useState<
    'paid' | 'failed' | 'canceled' | null
  >(null)
  /** Alleen klantscherm + IBAN-QR: wacht op gsm klant vóór completePayment (gewone kassa ongewijzigd). */
  const [klantschermBankPayPending, setKlantschermBankPayPending] = useState<
    | { kind: 'single'; method: 'CARD' | 'BANCONTACT' }
    | { kind: 'split'; cash: number; card: number }
    | null
  >(null)
  const paymentModalOpenRef = useRef(false)
  /** Korte bedankmelding op klantscherm na betaling */
  const [customerDisplayThankYou, setCustomerDisplayThankYou] = useState<{
    total: number
    until: number
    /** Unieke tafelcontext tijdens bedankfase (nummer + zone). */
    dineInSubtitle?: string
  } | null>(null)
  const customerDisplayBcRef = useRef<BroadcastChannel | null>(null)
  const cartLinesScrollRef = useRef<HTMLDivElement | null>(null)
  /** HTML bon wacht op modal als lokale Print Agent faalt; daarna printReceiptHtmlDocument */
  const [printAgentFallbackHtml, setPrintAgentFallbackHtml] = useState<string | null>(null)
  /**
   * Thermische print-status op het scherm — géén window.alert ná async (Chrome Android blokkeert dat).
   */
  const [thermalPrintBanner, setThermalPrintBanner] = useState<{
    variant: 'success' |  'error'
    message: string
  } | null>(null)
  /** Bon afdrukken in succesmodal: UI-lock tijdens await. */
  const [successReceiptPrintBusy, setSuccessReceiptPrintBusy] = useState(false)
  /** Gele kop / sidebar: voorlopige bon wordt afgedrukt. */
  const [draftBonPrinting, setDraftBonPrinting] = useState(false)

  /** Open tafelmand verplaatsen (long-press + sleep in tafelkiezer); raakt park/switch-mandlogica niet aan. */
  const transferOpenTableOrder = useCallback(
    (fromTableNr: string, toTableNr: string) => {
      const zone = pickerBrowseZone
      const fromTbl = kassaTableDisplayNumber(fromTableNr)
      const toTbl = kassaTableDisplayNumber(toTableNr)
      if (!fromTbl || !toTbl || fromTbl === toTbl) return

      const fromKey = tableOrderMapKey(zone, fromTbl)
      const toKey = tableOrderMapKey(zone, toTbl)
      if ((tableOrdersRef.current[fromKey]?.length ?? 0) === 0) return

      if (
        kassaTableDisplayNumber(tableNumber) === fromTbl &&
        dineInFloorZone === zone &&
        (cartRef.current.length > 0 || cart.length > 0)
      ) {
        setThermalPrintBanner({
          variant: 'error',
          message: t('kassaApp.tableTransferBlockedCart'),
        })
        return
      }

      const result = transferParkedTableOrder(tableOrdersRef.current, fromKey, toKey)
      if (!result) return

      playClick()
      cancelPersistTimer(fromKey)
      cancelPersistTimer(toKey)
      try {
        removeBarBonWatermarkSlot(tenant, fromKey)
      } catch {
        /* storage mag transfer niet breken */
      }

      tableOrdersRef.current = result.next
      pendingTableOrderLinesRef.current[fromKey] = []
      pendingTableOrderLinesRef.current[toKey] = result.next[toKey] ?? []

      flushSync(() => {
        setTableOrders(result.next)
      })

      const targetLines = result.next[toKey] ?? []
      if (targetLines.length > 0) {
        seedBarBonWatermarkFromTableLines(tenant, toKey, targetLines)
      }
      updateTableStatus(fromTbl, false, zone)
      updateTableStatus(toTbl, targetLines.length > 0, zone)
      queueMicrotask(() => syncFloorPlanStatusesFromOpenOrders(result.next))
      void persistOpenOrderRowToSupabase(zone, fromTbl, [])
      void persistOpenOrderRowToSupabase(zone, toTbl, targetLines)

      if (kassaTableDisplayNumber(tableNumber) === fromTbl && dineInFloorZone === zone) {
        setTableNumber(toTbl)
        setDineInFloorZone(zone)
        setTableOrderLinesInSidebar(true)
      }
    },
    [pickerBrowseZone, tableNumber, dineInFloorZone, cart.length, tenant, t, syncFloorPlanStatusesFromOpenOrders],
  )

  const paidReceiptPrintGuardRef = useRef<{
    key: string | null
    inFlight: boolean
    printedOkOnce: boolean
  }>({ key: null, inFlight: false, printedOkOnce: false })
  /**
   * Jeton quick flow heeft geen printknop — één auto-bon per JETON-verkoop (Lagoon + superadmin-flag).
   * Contant/pin/card: altijd handmatig via succesmodal (geen auto-bon).
   */
  const autoPrintJetonQuickReceiptKeyRef = useRef<string | null>(null)
  /** Jeton quick flow: na sluiten lastOrder wissen zodat succes niet opnieuw flitst. */
  const clearLastOrderOnSuccessCloseRef = useRef(false)
  const jetonQuickSuccessUiDismissedRef = useRef(false)
  const successAutoCloseTimerRef = useRef<number | null>(null)
  const [successModalAutoCloseMs, setSuccessModalAutoCloseMs] = useState<number | undefined>(
    undefined,
  )
  const clearSuccessAutoCloseTimer = useCallback(() => {
    if (successAutoCloseTimerRef.current != null) {
      window.clearTimeout(successAutoCloseTimerRef.current)
      successAutoCloseTimerRef.current = null
    }
  }, [])
  const closeSuccessReceiptModal = useCallback(() => {
    clearSuccessAutoCloseTimer()
    setSuccessModalAutoCloseMs(undefined)
    autoPrintJetonQuickReceiptKeyRef.current = null
    const wipeReceipt = clearLastOrderOnSuccessCloseRef.current
    if (wipeReceipt) {
      jetonQuickSuccessUiDismissedRef.current = true
      clearLastOrderOnSuccessCloseRef.current = false
    }
    flushSync(() => {
      setShowSuccessModal(false)
      if (wipeReceipt) setLastOrder(null)
    })
  }, [clearSuccessAutoCloseTimer])
  const closeSuccessReceiptModalRef = useRef(closeSuccessReceiptModal)
  closeSuccessReceiptModalRef.current = closeSuccessReceiptModal
  useEffect(() => () => clearSuccessAutoCloseTimer(), [clearSuccessAutoCloseTimer])

  const draftReceiptPrintGuardRef = useRef<{
    inFlight: boolean
    /** Laatste geslaagde voorlopige print — alleen cooldown tegen dubbeltik, geen permanent blok. */
    lastOkAt: number
  }>({ inFlight: false, lastOkAt: 0 })

  const [splitCash, setSplitCash] = useState(0)
  const [splitCard, setSplitCard] = useState(0)
  const [lastOrder, setLastOrder] = useState<KassaLastOrderReceipt | null>(null)
  const [showBtwBonModal, setShowBtwBonModal] = useState(false)
  const [btwBonPrinting, setBtwBonPrinting] = useState(false)
  const [btwBonPrintedOrderKey, setBtwBonPrintedOrderKey] = useState<string | null>(null)

  const [staffClockOpen, setStaffClockOpen] = useState(false)
  /** Snelmenu: alleen in- of uitklok-lijst; null = volledige klok-modal (sidebar). */
  const [staffClockQuickFocus, setStaffClockQuickFocus] = useState<'in' | 'out' | null>(null)
  const [staffSalesPickOpen, setStaffSalesPickOpen] = useState(false)
  const [staffClockList, setStaffClockList] = useState<
    { id: string; name: string; hasOpenSession: boolean }[]
  >([])
  const [staffClockListLoading, setStaffClockListLoading] = useState(false)
  /** Minstens één GET staff-lijst afgerond terwijl klok aan staat (voorkomt korte “niemand ingeklokt”-race). */
  const [staffClockListHydrated, setStaffClockListHydrated] = useState(false)
  const [staffClockBusy, setStaffClockBusy] = useState(false)
  const [staffClockPinModal, setStaffClockPinModal] = useState<{
    staffId: string
    staffName: string
    action: 'in' |  'out'
  } | null>(null)
  const [staffClockPinInput, setStaffClockPinInput] = useState('')
  const [staffClockPinError, setStaffClockPinError] = useState<string | null>(null)
  const [staffClockSummary, setStaffClockSummary] = useState<{
    staffName: string
    total: number
    orderCount: number
    orders: { order_number: number; total: number }[]
  } | null>(null)
  /** Verhoog bij annuleren/sluiten zodat late API-antwoorden geen state meer zetten (busy blijft niet hangen). */
  const staffClockPinReqGen = useRef(0)
  const lagoonNameGateRef = useRef<() => boolean>(() => false)
  const lagoonNamePromptedRef = useRef(false)
  const [activeStaffHydrated, setActiveStaffHydrated] = useState(false)
  const [activeKassaStaff, setActiveKassaStaffInner] = useState<{ id: string; name: string } | null>(
    null,
  )

  const setActiveKassaStaff = useCallback(
    (next: { id: string; name: string } | null) => {
      setActiveKassaStaffInner(next)
      if (next) clearLagoonOwnerPinUnlockIfStrict(tenant)
      void persistKassaActiveStaffToServer(tenant, next)
    },
    [tenant],
  )

  useLayoutEffect(() => {
    purgeLegacyKassaLocalStorage(tenant)
    void fetchKassaPosState(tenant).then((state) => {
      hydrateBarBonWatermarksFromStore(tenant, state.bar_bon_watermarks)
    })
    setActiveStaffHydrated(false)
    void loadKassaActiveStaffFromServer(tenant).then((stored) => {
      if (stored) setActiveKassaStaffInner(stored)
      setActiveStaffHydrated(true)
    })
  }, [tenant])

  /** Verwijder actieve verkoper uit UI/DB als die niet meer ingeklokt is (geen zwart vak). */
  useEffect(() => {
    if (demoViewOnly || !kassaStaffClockEnabled || !staffClockListHydrated || !activeKassaStaff) return
    const row = staffClockList.find((s) => s.id === activeKassaStaff.id)
    if (row && row.hasOpenSession) return
    setActiveKassaStaff(null)
  }, [
    demoViewOnly,
    kassaStaffClockEnabled,
    staffClockListHydrated,
    staffClockList,
    activeKassaStaff,
    setActiveKassaStaff,
  ])

  /** The Lagoon: een gekozen naam geldt één avond. De volgende avond moet opnieuw. */
  useEffect(() => {
    if (!isTheLagoonTenant(tenant) || demoViewOnly || !kassaStaffClockEnabled) return
    if (!staffClockListHydrated || !activeStaffHydrated || !activeKassaStaff) return
    const clockedInIds = staffClockList.filter((s) => s.hasOpenSession).map((s) => s.id)
    if (lagoonEveningPickIsCurrent(tenant, activeKassaStaff.id, clockedInIds)) return
    setActiveKassaStaff(null)
  }, [
    tenant,
    demoViewOnly,
    kassaStaffClockEnabled,
    staffClockListHydrated,
    activeStaffHydrated,
    staffClockList,
    activeKassaStaff,
    setActiveKassaStaff,
  ])

  /** The Lagoon: popup meteen bij openen, niet pas na de eerste producttik. */
  useEffect(() => {
    if (!isTheLagoonTenant(tenant) || demoViewOnly || !kassaStaffClockEnabled) return
    if (!staffClockListHydrated || !activeStaffHydrated || lagoonNamePromptedRef.current) return
    const clockedInIds = staffClockList.filter((s) => s.hasOpenSession).map((s) => s.id)
    if (lagoonEveningPickIsCurrent(tenant, activeKassaStaff?.id, clockedInIds)) return
    lagoonNamePromptedRef.current = true
    setStaffSalesPickOpen(true)
  }, [
    tenant,
    demoViewOnly,
    kassaStaffClockEnabled,
    staffClockListHydrated,
    activeStaffHydrated,
    staffClockList,
    activeKassaStaff,
  ])

  // Opties modal (editingCartKey = bestaande winkelmandregel aanpassen)
  const [optionsModal, setOptionsModal] = useState<{
    product: MenuProduct
    options: ProductOption[]
    selected: SelectedChoice[]
    editingCartKey?: string
    lineNote?: string
    lineNoteAsReceiptName?: boolean
  } | null>(null)

  // Blokkeer body scroll (iPad Safari fix)
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
      document.documentElement.style.overflow = ''
      window.scrollTo(0, 0)
      document.documentElement.scrollTop = 0
      document.body.scrollTop = 0
    }
  }, [])

  // ── PWA install prompt ────────────────────────────────────────────────────
  const [installPrompt, setInstallPrompt] = useState<any>(null)
  const [isInstalled, setIsInstalled] = useState(false)

  useEffect(() => {
    const handler = (e: any) => { e.preventDefault(); setInstallPrompt(e) }
    window.addEventListener('beforeinstallprompt', handler)
    if (window.matchMedia('(display-mode: standalone)').matches) setIsInstalled(true)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  const handleInstallPWA = async () => {
    if (!installPrompt) return
    installPrompt.prompt()
    const { outcome } = await installPrompt.userChoice
    if (outcome === 'accepted') { setInstallPrompt(null); setIsInstalled(true) }
  }

  // ── Menu laden: IndexedDB offline snapshot + Supabase online ─────────────
  const loadMenu = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = !!opts?.silent
    if (!silent) setMenuLoading(true)

    try {
      const snap = await offlineDbLoadMenuSnapshot(tenant)
      if (snap) {
        setCategories(dedupeCatalogById(JSON.parse(snap.categoriesJson)))
        setProducts(dedupeCatalogById(JSON.parse(snap.productsJson)))
        setProductsWithOptions([...new Set(JSON.parse(snap.productsWithOptionsJson) as string[])])
        setMenuLoading(false)
      }
    } catch {
      /* ignore */
    }

    try {
      const [cats, prods, withOpts, optionsMap] = await Promise.all([
        getMenuCategories(tenant),
        getMenuProducts(tenant),
        getProductsWithOptions(tenant),
        getAllMenuProductOptionsForTenant(tenant).catch(() => ({} as Record<string, ProductOption[]>)),
      ])
      const activeCats = dedupeCatalogById(cats.filter(c => c.is_active))
      const activeProds = dedupeCatalogById(prods.filter(p => p.is_active))
      setCategories(activeCats)
      setProducts(activeProds)
      optionsByProductIdRef.current = optionsMap
      const withOptsMerged = mergeProductIdsWithOptions(
        withOpts,
        productIdsWithActiveOptionsFromMap(optionsMap),
      )
      setProductsWithOptions(withOptsMerged)
      const catsJson = JSON.stringify(activeCats)
      const prodsJson = JSON.stringify(activeProds)
      const optsJson = JSON.stringify(withOptsMerged)
      void offlineDbSaveMenuSnapshot(tenant, {
        categoriesJson: catsJson,
        productsJson: prodsJson,
        productsWithOptionsJson: optsJson,
      })
    } catch {
      // Netwerkfout – IndexedDB snapshot hierboven is voldoende
    }
    setMenuLoading(false)
  }, [tenant])

  useEffect(() => {
    loadMenu()
  }, [tenant, loadMenu])

  useEffect(() => {
    if (tenantInfo == null) return
    if (!klantschermEnabled) {
      setCustomerDisplayToken(null)
      return
    }
    setCustomerDisplayToken(getOrCreateKlantschermSessionToken(tenant))
  }, [tenant, klantschermEnabled, tenantInfo])

  useEffect(() => {
    if (!klantschermEnabled) return
    const key = klantschermStorageKey(tenant)
    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== key) return
      const next = ev.newValue?.trim()
      if (next) setCustomerDisplayToken(next)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [tenant, klantschermEnabled])

  useEffect(() => {
    if (!klantschermEnabled) return
    void prefetchCustomerDisplayBounds(window)
  }, [tenant, klantschermEnabled])

  useEffect(() => {
    if (
      !klantschermEnabled ||
      !customerDisplayToken ||
      typeof BroadcastChannel === 'undefined'
    ) {
      customerDisplayBcRef.current?.close()
      customerDisplayBcRef.current = null
      return
    }
    const name = kassaCustomerDisplayChannelName(tenant, customerDisplayToken)
    customerDisplayBcRef.current?.close()
    const bc = new BroadcastChannel(name)
    bc.onmessage = (ev: MessageEvent<unknown>) => {
      const data = ev.data
      if (!isKlantschermQrPayStatusMessage(data)) return
      if (data.tenantSlug !== tenant) return
      setKlantschermQrPayAlert(data.status)
    }
    customerDisplayBcRef.current = bc
    return () => {
      customerDisplayBcRef.current?.close()
      customerDisplayBcRef.current = null
    }
  }, [tenant, customerDisplayToken, klantschermEnabled])

  useEffect(() => {
    if (!showSplitModal) return
    setCustomerDisplayShowQr(splitCard > 0)
  }, [showSplitModal, splitCard])

  /** QR pas bij openen betaalmodal resetten (niet bij elke render terwijl modal open blijft). */
  useEffect(() => {
    if (showPaymentModal && !paymentModalOpenRef.current) {
      setCustomerDisplayShowQr(false)
    }
    paymentModalOpenRef.current = showPaymentModal
  }, [showPaymentModal])

  useEffect(() => {
    if (!customerDisplayThankYou) return
    const ms = customerDisplayThankYou.until - Date.now()
    if (ms <= 0) {
      setCustomerDisplayThankYou(null)
      return
    }
    const id = window.setTimeout(() => setCustomerDisplayThankYou(null), ms)
    return () => window.clearTimeout(id)
  }, [customerDisplayThankYou])

  // Zorg dat product- en logo-afbeeldingen in de SW image-cache zitten (offline zichtbaar)
  useEffect(() => {
    if (products.length === 0) return
    if (typeof navigator !== 'undefined' && !navigator.onLine) return
    const urls: string[] = []
    for (const p of products) {
      if (p.image_url) urls.push(p.image_url)
    }
    if (tenantInfo?.logo_url) urls.push(tenantInfo.logo_url)
    prefetchProductImageUrls(urls).catch(() => {})
  }, [products, tenantInfo?.logo_url])

  // Tab terug naar voorgrond (Edge/Windows): menu verversen zonder heel het rooster te verbergen —
  // forceren van menuLoading gaf ±1s "Laden…" bij elke tab-switch.
  useEffect(() => {
    let lastSilentAt = 0
    const gapMs = 800
    const refreshSilentThrottled = () => {
      const now = Date.now()
      if (now - lastSilentAt < gapMs) return
      lastSilentAt = now
      void loadMenu({ silent: true })
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshSilentThrottled()
    }
    const onFocus = () => refreshSilentThrottled()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', onFocus)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('focus', onFocus)
    }
  }, [tenant, loadMenu])

  // Sound init
  useEffect(() => {
    setSoundsOn(getSoundsEnabled())
  }, [])

  // Online status check – gecombineerd: navigator.onLine + server ping
  useEffect(() => {
    const check = async () => {
      if (!navigator.onLine) { setIsOnline(false); return }
      try {
        const res = await fetch('/api/ping', { method: 'HEAD', cache: 'no-store'})
        setIsOnline(res.ok)
      } catch {
        setIsOnline(false)
      }
    }
    const goOnline = () => { setIsOnline(true); check() }
    const goOffline = () => setIsOnline(false)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    check()
    const interval = setInterval(check, 30000)
    return () => {
      clearInterval(interval)
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [tenant])

  const toggleSound = () => {
    const next = !soundsOn
    setSoundsOn(next)
    setSoundsEnabled(next)
    if (next) {
      activateAudioForIOS()
      initAudio()
    }
    playClick()
  }

  // ── Cart ─────────────────────────────────────────────────────────────────
  const tableHasOpenOrder = (zone: FloorPlanZone, tblNr: string, cartRound: CartItem[]) => {
    const slotKey = tableOrderMapKey(zone, kassaTableDisplayNumber(tblNr))
    const parked = tableOrders[slotKey]?.length ?? 0
    return parked > 0 || cartRound.length > 0
  }

  const resolveKassaProductOptions = useCallback(
    async (productId: string): Promise<ProductOption[]> => {
      const cached = readCachedProductOptions(productId, optionsByProductIdRef.current)
      if (!shouldFetchProductOptionsFallback(cached, productId, productIdsWithOptionsSet)) {
        return cached ?? []
      }
      const opts = await getOptionsForProduct(productId)
      if (opts.length > 0) {
        optionsByProductIdRef.current = {
          ...optionsByProductIdRef.current,
          [productId]: opts,
        }
      }
      return opts
    },
    [productIdsWithOptionsSet],
  )

  const addToCart = (
    product: MenuProduct,
    choices: SelectedChoice[] = [],
    lineNote?: string,
  ) => {
    scheduleAddToCartSound()
    const pid = product.id!
    const note = normalizeKassaLineNote(lineNote)
    const cartKey = buildKassaCartLineKey(pid, choices, note)
    setCart(prev => {
      const existing = prev.find(i => i.cartKey === cartKey)
      const updated = existing
        ? prev.map(i => i.cartKey === cartKey ? { ...i, quantity: i.quantity + 1 } : i)
        : [
            ...prev,
            {
              product,
              quantity: 1,
              choices,
              cartKey,
              ...(note ? { lineNote: note } : {}),
            },
          ]
      if (tableNumber) {
        updateTableStatus(tableNumber, tableHasOpenOrder(dineInFloorZone, tableNumber, updated), dineInFloorZone)
      }
      return updated
    })
  }

  handleProductClickRef.current = async (product: MenuProduct) => {
    if (lagoonNameGateRef.current()) return
    if (product.id && productIdsWithOptionsSet.has(product.id)) {
      const pid = product.id!
      const cached = readCachedProductOptions(pid, optionsByProductIdRef.current)
      if (!shouldFetchProductOptionsFallback(cached, pid, productIdsWithOptionsSet)) {
        setOptionsModal({
          product,
          options: cached ?? [],
          selected: [],
          lineNote: '',
        })
        return
      }
      const opts = await resolveKassaProductOptions(pid)
      setOptionsModal({
        product,
        options: opts,
        selected: [],
        lineNote: '',
      })
    } else {
      addToCart(product)
    }
  }

  const handleProductClick = useCallback((product: MenuProduct) => {
    void handleProductClickRef.current(product)
  }, [])

  const handleCategorySelect = useCallback((cat: MenuCategory) => {
    startTransition(() => setSelectedCategory(cat))
  }, [])

  const handleCategoryClear = useCallback(() => {
    startTransition(() => setSelectedCategory(null))
  }, [])

  const toggleKassaQuickMenu = useCallback(() => {
    playClick()
    setKassaQuickMenuVisible((open) => !open)
  }, [])

  /** Open opties-modal om toppings/sauzen en opmerking van een mandregel te wijzigen (alle tenants). */
  const openEditCartItem = async (item: CartItem) => {
    if (demoViewOnly) return
    const pid = item.product.id
    if (!pid) return
    const isCustomAmount = String(pid).startsWith('custom-')
    let opts: ProductOption[] = []
    if (!isCustomAmount && productIdsWithOptionsSet.has(pid)) {
      const cached = readCachedProductOptions(pid, optionsByProductIdRef.current)
      opts =
        !shouldFetchProductOptionsFallback(cached, pid, productIdsWithOptionsSet)
          ? (cached ?? [])
          : await resolveKassaProductOptions(pid)
    }
    playClick()
    setOptionsModal({
      product: item.product,
      options: opts,
      selected: item.choices?.length ? [...item.choices] : [],
      editingCartKey: item.cartKey,
      lineNote: item.lineNote ?? '',
    })
  }

  const setOptionsModalLineNote = useCallback((lineNote: string) => {
    setOptionsModal((prev) => (prev ? { ...prev, lineNote } : prev))
  }, [])

  const toggleChoice = (option: ProductOption, choice: ProductOptionChoice) => {
    setOptionsModal(prev => {
      if (!prev) return prev
      const isSingle = option.type === 'single'
      const alreadySelected = prev.selected.find(s => s.choiceId === choice.id)
      let newSelected: SelectedChoice[]
      if (alreadySelected) {
        newSelected = prev.selected.filter(s => s.choiceId !== choice.id)
      } else if (isSingle) {
        newSelected = [...prev.selected.filter(s => s.optionId !== option.id!), {
          optionId: option.id!, optionName: option.name,
          choiceId: choice.id!, choiceName: choice.name, price: choice.price
        }]
      } else {
        newSelected = [...prev.selected, {
          optionId: option.id!, optionName: option.name,
          choiceId: choice.id!, choiceName: choice.name, price: choice.price
        }]
      }
      return { ...prev, selected: newSelected }
    })
  }

  const confirmOptions = () => {
    if (!optionsModal) return
    const missing = optionsModal.options.filter(o => o.required && !optionsModal.selected.find(s => s.optionId === o.id))
    if (missing.length > 0) {
      playClick()
      alert(t('kassaApp.optionChoosePrompt').replace('{name}', missing[0].name))
      return
    }

    const { product, selected, editingCartKey, lineNote } = optionsModal
    const note = normalizeKassaLineNote(lineNote)

    if (editingCartKey) {
      scheduleAddToCartSound()
      const oldQty = cart.find(i => i.cartKey === editingCartKey)?.quantity ?? 1
      const cartKey = buildKassaCartLineKey(product.id!, selected, note)

      setCart(prev => {
        const without = prev.filter(i => i.cartKey !== editingCartKey)
        const existing = without.find(i => i.cartKey === cartKey)
        const nextLine: CartItem = {
          product,
          quantity: oldQty,
          choices: selected,
          cartKey,
          ...(note ? { lineNote: note } : {}),
        }
        let updated: CartItem[]
        if (existing) {
          updated = without.map(i =>
            i.cartKey === cartKey ? { ...i, quantity: i.quantity + oldQty } : i
          )
        } else {
          updated = [...without, nextLine]
        }
        if (tableNumber) {
          updateTableStatus(tableNumber, tableHasOpenOrder(dineInFloorZone, tableNumber, updated), dineInFloorZone)
        }
        return updated
      })
    } else {
      addToCart(product, selected, note)
    }
    setOptionsModal(null)
  }

  const updateQty = (cartKey: string, qty: number) => {
    if (qty <= 0) scheduleKassaTapSound(playRemove)
    else scheduleKassaTapSound(playClick)
    setCart(prev => {
      const updated = qty <= 0
        ? prev.filter(i => i.cartKey !== cartKey)
        : prev.map(i => i.cartKey === cartKey ? { ...i, quantity: qty } : i)
      if (tableNumber) {
        updateTableStatus(tableNumber, tableHasOpenOrder(dineInFloorZone, tableNumber, updated), dineInFloorZone)
      }
      return updated
    })
  }

  const activeTableSlotKey = useMemo(() => {
    const tbl = kassaTableDisplayNumber(tableNumber)
    if (orderType !== 'DINE_IN' || !tbl) return null
    return tableOrderMapKey(dineInFloorZone, tbl)
  }, [orderType, tableNumber, dineInFloorZone])

  const parkedOnTableLines = useMemo((): CartItem[] => {
    if (!activeTableSlotKey) return []
    return tableOrders[activeTableSlotKey] ?? []
  }, [activeTableSlotKey, tableOrders])

  /** Open tafelmand in sidebar — niet direct na parkeren (mand moet leeg ogen). */
  const showParkedTableLinesInSidebar = showParkedTableLinesInKassaSidebar({
    tableOrderLinesInSidebar,
    parkedLineCount: parkedOnTableLines.length,
  })

  const parkedOnlySidebarView = useMemo(
    () => !numpadPanelVisible && cart.length === 0 && showParkedTableLinesInSidebar,
    [numpadPanelVisible, cart.length, showParkedTableLinesInSidebar],
  )

  const updateParkedOnTableQty = (cartKey: string, qty: number) => {
    if (!activeTableSlotKey || !tableNumber || orderType !== 'DINE_IN') return
    if (demoViewOnly) return
    const zone = dineInFloorZone
    const tbl = kassaTableDisplayNumber(tableNumber)
    if (qty <= 0) scheduleKassaTapSound(playRemove)
    else scheduleKassaTapSound(playClick)
    setTableOrders((prev) => {
      const lines = prev[activeTableSlotKey] ?? []
      const updated =
        qty <= 0
          ? lines.filter((i) => i.cartKey !== cartKey)
          : lines.map((i) => (i.cartKey === cartKey ? { ...i, quantity: qty } : i))
      const next = { ...prev, [activeTableSlotKey]: updated }
      tableOrdersRef.current = next
      updateTableStatus(tbl, updated.length > 0, zone)
      if (updated.length === 0) {
        try {
          removeBarBonWatermarkSlot(tenant, activeTableSlotKey)
        } catch {
          /* storage mag tafel-sync niet breken */
        }
      }
      cancelPersistTimer(activeTableSlotKey)
      void persistOpenOrderRowToSupabase(zone, tbl, updated)
      return next
    })
  }

  /** Volledige rekening (op tafel + deze ronde) voor totaal, betalen en voorlopige bon. */
  const billLines = useMemo((): CartItem[] => {
    const raw = activeTableSlotKey ? mergeCartLinesForTable(parkedOnTableLines, cart) : cart
    return hydrateKassaCartItemsFromCatalog(raw, products)
  }, [activeTableSlotKey, parkedOnTableLines, cart, products])

  useEffect(() => {
    if (billLines.length === 0) {
      payInFlightRef.current = false
      setPayInFlight(false)
    }
  }, [billLines.length])

  const sidebarShowsOrderPanel = kassaSidebarShowsOrderLinePanel({
    cartLineCount: cart.length,
    showParkedTableLinesInSidebar,
  })
  const sidebarShowsLegacyParkedHeader = false

  const total = useMemo(
    () =>
      billLines.reduce((sum, i) => {
        const choicesTotal = (i.choices || []).reduce((s, c) => s + c.price, 0)
        return sum + (i.product.price + choicesTotal) * i.quantity
      }, 0),
    [billLines],
  )
  const ohGreenKassa = isOhGreenKassaTenant(tenant, tenantInfo?.business_name)
  const ohGreenClassicFlatTiles = ohGreenClassicFlatMenuTiles(
    tenant,
    kassaClassicDark,
    tenantInfo?.business_name,
  )
  const [ticketDiscountOn, setTicketDiscountOn] = useState(false)
  const ticketDiscountActive = ohGreenKassa && ticketDiscountOn && total > 0
  const ticketDiscount = useMemo(
    () => (ticketDiscountActive ? kassaTicketDiscountFromGross(total) : { discount: 0, payable: Math.round(total * 100) / 100 }),
    [ticketDiscountActive, total],
  )
  const payableTotal = ticketDiscount.payable
  useEffect(() => {
    if (billLines.length === 0 && ticketDiscountOn) setTicketDiscountOn(false)
  }, [billLines.length, ticketDiscountOn])

  const jetonOrderLines = useMemo(
    () =>
      billLines.map((line) => ({
        quantity: line.quantity,
        name: line.product.name,
      })),
    [billLines],
  )

  const cartRoundTotalIncl = useMemo(
    () => cart.reduce((sum, line) => sum + kassaCartLineTotalIncl(line), 0),
    [cart],
  )

  const draftBonLineItems = billLines

  const draftBonTotal = useMemo(
    () =>
      draftBonLineItems.reduce((sum, i) => {
        const choicesTotal = (i.choices || []).reduce((s, c) => s + c.price, 0)
        return sum + (i.product.price + choicesTotal) * i.quantity
      }, 0),
    [draftBonLineItems],
  )

  /** Compacte chrome (boven/onder) zodat productveld maximaal ruimte houdt. */
  const kassaSidebarFooterTier = useMemo<'comfort' |  'compact' |  'dense'>(() => {
    const n = billLines.length
    if (n === 0) return 'compact'
    return 'dense'
  }, [billLines.length])

  useEffect(() => {
    if (cart.length === 0) return
    const el = cartLinesScrollRef.current
    if (!el) return
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight
    })
  }, [cart.length])

  const pickerTables = kassaTablesByZone[pickerBrowseZone]
  const pickerStools = kassaStoolsByZone[pickerBrowseZone]

  const onFloorPlanTablesPersisted = useCallback((zone: FloorPlanZone, tables: FloorPlanTable[]) => {
    const fixed = sanitizeFloorPlanTables(tables)
    setKassaTablesByZone((prev) => ({ ...prev, [zone]: fixed }))
  }, [])

  const onFloorPlanTablesPersistLifecycle = useCallback((zone: FloorPlanZone, phase: 'start' |  'end') => {
    if (phase === 'start') {
      floorPlanTablesPersistInflightRef.current[zone] =
        (floorPlanTablesPersistInflightRef.current[zone] ?? 0) + 1
    } else {
      const n = (floorPlanTablesPersistInflightRef.current[zone] ?? 1) - 1
      if (n <= 0) {
        const next = { ...floorPlanTablesPersistInflightRef.current }
        delete next[zone]
        floorPlanTablesPersistInflightRef.current = next
      } else {
        floorPlanTablesPersistInflightRef.current[zone] = n
      }
    }
  }, [])

  /** Klantscherm: vooraf gelokaliseerde regel tafel + zone (BroadcastChannel). */
  const customerDisplayDineInSubtitle = useMemo((): string | undefined => {
    if (orderType !== 'DINE_IN' || !tableNumber) return undefined
    const zoneLabel =
      dineInFloorZone === FLOOR_PLAN_ZONE_TERRACE
        ? t('kassaApp.floorZoneTerrace')
        : t('kassaApp.floorZoneInside')
    return t('kassaCustomerDisplay.dineInTableZoneLine')
      .replace(/\{number\}/g, String(tableNumber))
      .replace(/\{zone\}/g, zoneLabel)
  }, [orderType, tableNumber, dineInFloorZone, t])

  const customerDisplayBusinessName = useMemo(
    () =>
      tenantInfo?.business_name ??
      tenant
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' '),
    [tenant, tenantInfo?.business_name],
  )

  /** Alleen bij klantscherm aan: bedankfase direct naar tweede scherm (geen impact zonder klantscherm). */
  const showKlantschermThankYou = useCallback(
    (paidTotal: number) => {
      if (!klantschermEnabled) return
      const totalInclVat = Math.round(paidTotal * 100) / 100
      const until = Date.now() + KASSA_CUSTOMER_DISPLAY_THANK_YOU_MS
      setCustomerDisplayThankYou({
        total: totalInclVat,
        until,
        dineInSubtitle: customerDisplayDineInSubtitle,
      })
      const bc = customerDisplayBcRef.current
      if (!bc || !customerDisplayToken) return
      const msg: KassaCustomerDisplayMessage = {
        v: 1,
        phase: 'thankYou',
        tenantSlug: tenant,
        businessName: customerDisplayBusinessName,
        totalInclVat,
        dineInSubtitle: customerDisplayDineInSubtitle,
      }
      try {
        bc.postMessage(msg)
      } catch {
        /* ignore */
      }
    },
    [
      klantschermEnabled,
      customerDisplayDineInSubtitle,
      customerDisplayToken,
      tenant,
      customerDisplayBusinessName,
    ],
  )

  const openKlantschermWindow = useCallback(() => {
    if (typeof window === 'undefined' || !klantschermEnabled) return
    let tok = customerDisplayToken ?? readKlantschermSessionToken(tenant)
    if (!tok) {
      tok = createKlantschermSessionToken()
      writeKlantschermSessionToken(tenant, tok)
      setCustomerDisplayToken(tok)
    }
    const url = klantschermPublicUrl(tenant, tok, window.location.origin)
    const winName = `vysion_klantscherm_${tenant}`

    const cached = readCachedSecondaryBounds()
    const heuristic = heuristicSecondaryBoundsSync(window.screen)
    const syncBounds = cached ?? heuristic

    let features =
      'popup=yes,width=520,height=380,menubar=no,toolbar=no,location=no,status=no,scrollbars=yes,resizable=yes'
    if (syncBounds) {
      features = buildCustomerDisplayPopupFeatures(syncBounds)
    }

    const w = window.open(url, winName, features)
    if (!w) {
      window.alert(t('kassaApp.customerDisplayOpenFailed'))
      return
    }

    if (syncBounds) {
      applyCustomerDisplayWindowBounds(w, syncBounds)
      pulseApplyCustomerDisplayBounds(w, syncBounds, 12_000)
    }

    const reposition = async () => {
      const fresh = await resolveSecondaryBoundsViaApi(window)
      const bounds = fresh ?? syncBounds
      if (fresh) writeCachedSecondaryBounds(fresh)
      if (bounds && !w.closed) {
        pulseApplyCustomerDisplayBounds(w, bounds, 12_000)
        await positionCustomerDisplayWindow(w)
        await new Promise((r) => setTimeout(r, 120))
        await positionCustomerDisplayWindow(w)
      }
    }
    void reposition()
  }, [tenant, customerDisplayToken, klantschermEnabled, t])

  /** Klantscherm aan in instellingen → token + popup één keer per kassa-sessie. */
  useEffect(() => {
    if (!klantschermEnabled || typeof window === 'undefined') return
    if (tenantInfo == null) return
    const sk = klantschermAutoOpenSessionKey(tenant)
    try {
      if (sessionStorage.getItem(sk) === '1') return
    } catch {
      return
    }
    const id = window.setTimeout(() => {
      openKlantschermWindow()
      try {
        sessionStorage.setItem(sk, '1')
      } catch {
        /* ignore */
      }
    }, 900)
    return () => window.clearTimeout(id)
  }, [klantschermEnabled, tenant, tenantInfo, openKlantschermWindow])

  /** Mand + bon: categorievolgorde uit menu (niet tikvolgorde). */
  const cartLinesByCategory = useMemo(
    () => sortKassaCartLinesByMenuCategory(cart, categories),
    [cart, categories],
  )

  const parkedLinesByCategory = useMemo(
    () => sortKassaCartLinesByMenuCategory(parkedOnTableLines, categories),
    [parkedOnTableLines, categories],
  )

  const billLinesByCategory = useMemo(
    () => sortKassaCartLinesByMenuCategory(billLines, categories),
    [billLines, categories],
  )

  useEffect(() => {
    const bc = customerDisplayBcRef.current
    if (!bc || !customerDisplayToken || !klantschermEnabled) return

    const businessName =
      tenantInfo?.business_name ??
      tenant
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ')
    const fallbackVatRate = resolveTenantBtwPercentage(tenant, tenantInfo?.btw_percentage, 6)
    const totalInclVat = Math.round(payableTotal * 100) / 100

    let msg: KassaCustomerDisplayMessage
    const thankYouActive =
      customerDisplayThankYou !== null && Date.now() < customerDisplayThankYou.until

    if (thankYouActive && customerDisplayThankYou) {
      msg = {
        v: 1,
        phase: 'thankYou',
        tenantSlug: tenant,
        businessName,
        totalInclVat: customerDisplayThankYou.total,
        dineInSubtitle: customerDisplayThankYou.dineInSubtitle,
      }
    } else if (
      billLines.length === 0 &&
      !showPaymentModal &&
      !showSplitModal &&
      !showTerminalPayModal &&
      !klantschermBankPayPending
    ) {
      msg = { v: 1, phase: 'idle', tenantSlug: tenant, businessName }
    } else if (
      (showPaymentModal ||
        showSplitModal ||
        showTerminalPayModal ||
        klantschermBankPayPending) &&
      billLines.length > 0
    ) {
      const splitCd = computeInclusiveVatSplitFromCart(billLines, resolveCartLineVat)
      const subtotalExVat = splitCd.subtotalExcl
      const vatAmount = splitCd.totalTax
      const vatLines =
        splitCd.byRate.length > 1
          ? splitCd.byRate.map((l) => ({ rate: l.rate, amount: l.tax }))
          : undefined
      const vatRate = splitCd.byRate.length === 1 ? splitCd.byRate[0].rate : fallbackVatRate
      const qrPayAmount =
        klantschermBankPayPending?.kind === 'split'
          ? Math.round(klantschermBankPayPending.card * 100) / 100
          : showSplitModal && splitCard > 0
            ? Math.round(splitCard * 100) / 100
            : totalInclVat
      const showKlantschermQr =
        customerDisplayShowQr &&
        (klantschermBankPayPending != null ||
          showTerminalPayModal ||
          (showSplitModal ? splitCard > 0 : showPaymentModal || showTerminalPayModal))
      msg = {
        v: 1,
        phase: 'checkout',
        tenantSlug: tenant,
        businessName,
        lines: buildKassaCustomerDisplayLines(billLinesByCategory),
        subtotalExVat,
        vatRate,
        vatAmount,
        ...(vatLines ? { vatLines } : {}),
        totalInclVat,
        dineInSubtitle: customerDisplayDineInSubtitle,
        showKlantschermQr,
        qrPayAmount,
      }
    } else if (billLines.length > 0) {
      msg = {
        v: 1,
        phase: 'cart',
        tenantSlug: tenant,
        businessName,
        lines: buildKassaCustomerDisplayLines(billLinesByCategory),
        totalInclVat,
        dineInSubtitle: customerDisplayDineInSubtitle,
      }
    } else {
      msg = { v: 1, phase: 'idle', tenantSlug: tenant, businessName }
    }

    const tmr = window.setTimeout(() => {
      try {
        bc.postMessage(msg)
      } catch {
        /* ignore */
      }
    }, 60)
    return () => window.clearTimeout(tmr)
  }, [
    tenant,
    customerDisplayToken,
    klantschermEnabled,
    billLines,
    billLinesByCategory,
    payableTotal,
    showPaymentModal,
    showSplitModal,
    showTerminalPayModal,
    customerDisplayShowQr,
    klantschermBankPayPending,
    splitCard,
    tenantInfo?.business_name,
    tenantInfo?.btw_percentage,
    customerDisplayThankYou,
    customerDisplayDineInSubtitle,
    resolveCartLineVat,
  ])

  /** Totaal per product-id voor tegel-badge; vermijdt O(producten × mandregels) bij elke qty-wijziging. */
  const cartQtyByProductId = useMemo(() => {
    const m = new Map<string, number>()
    for (const line of cart) {
      const id = line.product.id
      if (!id || String(id).startsWith('custom-')) continue
      const key = String(id)
      m.set(key, (m.get(key) ?? 0) + line.quantity)
    }
    return m
  }, [cart])

  /** Categorietegel-foto: eigen `image_url`als gezet, anders eerste productfoto in categorie. */
  const categoryTileImageByCategoryId = useMemo(() => {
    const m = new Map<string, { url: string }>()
    for (const c of categories) {
      const id = c.id != null ? String(c.id) : ''
      const u = (c.image_url || '').trim()
      if (id && u) m.set(id, { url: u })
    }
    for (const p of products) {
      const cid = p.category_id
      if (!cid || !p.image_url) continue
      const key = String(cid)
      if (!m.has(key)) m.set(key, { url: p.image_url })
    }
    return m
  }, [categories, products])

  const productsInSelectedCategory = useMemo(() => {
    if (!selectedCategory) return []
    return products
      .filter(p => p.category_id === selectedCategory.id)
      .sort(compareMenuProductsBySortOrder)
  }, [products, selectedCategory])

  const productGridById = useMemo(() => {
    const m = new Map<string, MenuProduct>()
    for (const p of productsInSelectedCategory) {
      if (p.id != null) m.set(String(p.id), p)
    }
    return m
  }, [productsInSelectedCategory])

  const categoryGridById = useMemo(() => {
    const m = new Map<string, MenuCategory>()
    for (const c of categories) {
      if (c.id != null) m.set(String(c.id), c)
    }
    return m
  }, [categories])

  const handleProductGridPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const chip = (e.target as HTMLElement).closest('[data-kassa-product-id]')
    productTilePointerRef.current =
      chip instanceof HTMLElement ? { pointerId: e.pointerId, x: e.clientX, y: e.clientY, chip } : null
  }, [])

  const handleProductGridPointerCancel = useCallback(() => {
    productTilePointerRef.current = null
  }, [])

  const handleProductGridPointerUp = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const start = productTilePointerRef.current
      productTilePointerRef.current = null
      if (!start || start.pointerId !== e.pointerId) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      const dx = Math.abs(e.clientX - start.x)
      const dy = Math.abs(e.clientY - start.y)
      if (dx > KASSA_TILE_TAP_SLOP_PX || dy > KASSA_TILE_TAP_SLOP_PX) return
      const endChip = (e.target as HTMLElement).closest('[data-kassa-product-id]')
      if (!(endChip instanceof HTMLElement) || endChip !== start.chip) return
      const id = endChip.dataset.kassaProductId
      if (!id) return
      const picked = productGridById.get(id)
      if (!picked) return
      suppressProductGridClickRef.current = true
      void handleProductClick(picked)
    },
    [productGridById, handleProductClick],
  )

  const handleProductGridClick = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      if (suppressProductGridClickRef.current) {
        suppressProductGridClickRef.current = false
        return
      }
      const el = (e.target as HTMLElement).closest('[data-kassa-product-id]')
      if (!el || !(el instanceof HTMLElement)) return
      const id = el.dataset.kassaProductId
      if (!id) return
      const picked = productGridById.get(id)
      if (picked) void handleProductClick(picked)
    },
    [productGridById, handleProductClick],
  )

  const handleCategoryGridPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const chip = (e.target as HTMLElement).closest('[data-kassa-category-id]')
    categoryTilePointerRef.current =
      chip instanceof HTMLElement ? { pointerId: e.pointerId, x: e.clientX, y: e.clientY, chip } : null
  }, [])

  const handleCategoryGridPointerCancel = useCallback(() => {
    categoryTilePointerRef.current = null
  }, [])

  const handleCategoryGridPointerUp = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const start = categoryTilePointerRef.current
      categoryTilePointerRef.current = null
      if (!start || start.pointerId !== e.pointerId) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      const dx = Math.abs(e.clientX - start.x)
      const dy = Math.abs(e.clientY - start.y)
      if (dx > KASSA_TILE_TAP_SLOP_PX || dy > KASSA_TILE_TAP_SLOP_PX) return
      const endChip = (e.target as HTMLElement).closest('[data-kassa-category-id]')
      if (!(endChip instanceof HTMLElement) || endChip !== start.chip) return
      const id = endChip.dataset.kassaCategoryId
      if (!id) return
      const picked = categoryGridById.get(id)
      if (!picked) return
      suppressCategoryGridClickRef.current = true
      handleCategorySelect(picked)
    },
    [categoryGridById, handleCategorySelect],
  )

  const handleCategoryGridClick = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      if (suppressCategoryGridClickRef.current) {
        suppressCategoryGridClickRef.current = false
        return
      }
      const el = (e.target as HTMLElement).closest('[data-kassa-category-id]')
      if (!el || !(el instanceof HTMLElement)) return
      const id = el.dataset.kassaCategoryId
      if (!id) return
      const picked = categoryGridById.get(id)
      if (picked) handleCategorySelect(picked)
    },
    [categoryGridById, handleCategorySelect],
  )

  const handleCategoryStripPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const chip = (e.target as HTMLElement).closest('[data-kassa-strip-category-id]')
    categoryStripPointerRef.current = {
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      chip: chip instanceof HTMLElement ? chip : null,
      scrollLeft: kassaCategoryStripRef.current?.scrollLeft ?? 0,
    }
  }, [])

  const handleCategoryStripPointerCancel = useCallback(() => {
    categoryStripPointerRef.current = null
  }, [])

  const handleCategoryStripPointerUp = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const start = categoryStripPointerRef.current
      categoryStripPointerRef.current = null
      if (!start || start.pointerId !== e.pointerId) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      if (!start.chip) return

      const scrollEl = kassaCategoryStripRef.current
      if (
        scrollEl &&
        Math.abs(scrollEl.scrollLeft - start.scrollLeft) > KASSA_STRIP_SCROLL_DELTA_PX
      ) {
        return
      }

      const dx = e.clientX - start.x
      const dy = e.clientY - start.y
      const adx = Math.abs(dx)
      const ady = Math.abs(dy)
      if (adx > KASSA_STRIP_SCROLL_AXIS_MIN_PX && adx >= ady) return
      if (adx > KASSA_STRIP_TAP_SLOP_PX || ady > KASSA_STRIP_TAP_SLOP_PX) return

      const endChip = (e.target as HTMLElement).closest('[data-kassa-strip-category-id]')
      if (!(endChip instanceof HTMLElement) || endChip !== start.chip) return
      const id = endChip.dataset.kassaStripCategoryId
      if (!id) return
      const picked = categoryGridById.get(id)
      if (!picked) return
      suppressCategoryStripClickRef.current = true
      handleCategorySelect(picked)
    },
    [categoryGridById, handleCategorySelect],
  )

  const handleCategoryStripClick = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      if (suppressCategoryStripClickRef.current) {
        suppressCategoryStripClickRef.current = false
        return
      }
      const el = (e.target as HTMLElement).closest('[data-kassa-strip-category-id]')
      if (!el || !(el instanceof HTMLElement)) return
      const id = el.dataset.kassaStripCategoryId
      if (!id) return
      const picked = categoryGridById.get(id)
      if (picked) handleCategorySelect(picked)
    },
    [categoryGridById, handleCategorySelect],
  )

  // ── Numpad ────────────────────────────────────────────────────────────────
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
      if (key === '.' || key === ',') {
        const parts = prev.split(/[+\-×]/)
        const last = parts[parts.length - 1] ?? ''
        if (!last.includes('.') && !last.includes(',')) return prev + key
        return prev
      }
      return prev + key
    })
  }, [])

  const addCustomAmount = () => {
    const amount = parseKassaNumpadAmount(numpadValue)
    const note = normalizeKassaLineNote(numpadLineNote)
    if (!kassaNumpadCustomLineCanAdd(amount, note)) return
    if (amount !== null) {
      const custom: MenuProduct = {
        id: `custom-${Date.now()}`,
        tenant_slug: tenant,
        category_id: null,
        name: `Bedrag €${amount.toFixed(2)}`,
        description: '',
        price: amount,
        image_url: '',
        is_active: true,
        is_popular: false,
        sort_order: 0,
        allergens: [],
      }
      const cartKey = buildKassaCartLineKey(custom.id!, [], note)
      setCart((prev) => {
        const updated = [
          ...prev,
          {
            product: custom,
            quantity: 1,
            cartKey,
            ...(note ? { lineNote: note } : {}),
          },
        ]
        if (tableNumber) {
          updateTableStatus(tableNumber, tableHasOpenOrder(dineInFloorZone, tableNumber, updated), dineInFloorZone)
        }
        return updated
      })
      setNumpadValue('')
      setNumpadLineNote('')
    }
  }

  const selectOrderType = useCallback((type: OrderType) => {
    const now = Date.now()
    const repeat = now - orderTypeTapAtRef.current < 400
    orderTypeTapAtRef.current = now
    if (!repeat) {
      playClick()
      setTicketDiscountOn(false)
    }
    commitOrderType(type)
  }, [commitOrderType])

  useKassaOfflineFlushBridge(tenant, flushOfflineOrdersRef)

  const clearTableAfterPayment = async (
    zone: FloorPlanZone,
    tblNr: string,
    opts?: { suppressGen?: number },
  ): Promise<boolean> => {
    const slotKey = tableOrderMapKey(zone, tblNr)
    const suppressGen = opts?.suppressGen ?? beginTableSlotClearSuppress(slotKey)
    cancelPersistTimer(slotKey)
    // Na betaling geen pending-merge meer: anders komt tafelmand terug bij focus/realtime (commitCartRoundToTable zet deze ref).
    delete pendingTableOrderLinesRef.current[slotKey]
    removeBarBonWatermarkSlot(tenant, slotKey)
    setTableOrderLinesInSidebar(true)
    setTableOrders((prev) => {
      const next = { ...prev }
      delete next[slotKey]
      tableOrdersRef.current = next
      queueMicrotask(() => syncFloorPlanStatusesFromOpenOrders(next))
      return next
    })
    updateTableStatus(tblNr, false, zone)
    void clearStoolStatusOnFloorDecor(tenant, zone, tblNr)
    try {
      await persistOpenOrderRowToSupabase(zone, tblNr, [])
      ackTableSlotClearSuppress(slotKey, suppressGen)
      return true
    } catch (err) {
      console.error('[kassa] clearTableAfterPayment persist failed', err)
      return false
    }
  }

  /** Kar leegmaken; bij tafel ook open mand + DB-order (na gele bon of bij fout). */
  const clearCart = () => {
    scheduleKassaTapSound(playRemove)
    setCart([])
    if (orderType === 'DINE_IN' && tableNumber) {
      void clearTableAfterPayment(dineInFloorZone, tableNumber)
      return
    }
    if (tableNumber) {
      updateTableStatus(
        tableNumber,
        tableHasOpenOrder(dineInFloorZone, tableNumber, []),
        dineInFloorZone,
      )
    }
  }

  const completePayment = async (
    method: PaymentMethodType,
    splitAmounts?: { cash: number; card: number },
    opts?: { preLocked?: boolean },
  ) => {
    if (billLines.length === 0) {
      if (opts?.preLocked) releasePayInFlight()
      return
    }
    if (!opts?.preLocked && !lockPayInFlight()) return

    clearSuccessAutoCloseTimer()
    setSuccessModalAutoCloseMs(undefined)

    const createdAt = new Date()
    const kassa_client_uuid =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${tenant}-${createdAt.getTime()}-${Math.random().toString(36).slice(2, 12)}`
    const shortRef = kassa_client_uuid.replace(/-/g, '').slice(-10).toUpperCase()

    const dineInSettleAtCheckout =
      orderType === 'DINE_IN' && tableNumber.trim()
        ? { zone: dineInFloorZone, tblNr: tableNumber.trim() }
        : null

    if (method === 'SPLIT') {
      const sc = splitAmounts?.cash ?? 0
      const sd = splitAmounts?.card ?? 0
      if (Math.abs(payableTotal - sc - sd) > 0.02) {
        releasePayInFlight()
        return
      }
    }

    flushSync(() => {
      setShowPaymentModal(false)
      setShowJetonPaymentModal(false)
      setShowSplitModal(false)
      setTicketDiscountOn(false)
      setCustomerDisplayShowQr(false)
      setKlantschermBankPayPending(null)
    })

    const freshVatLookup = categoryVatLookup
    const freshProductCategoryById = productCategoryById
    const freshProds = products
    const linesForVatBase = hydrateKassaCartItemsFromCatalog(billLines, freshProds)
    const chargeTotal = Math.round(payableTotal * 100) / 100
    const discountEuro = Math.round((total - chargeTotal) * 100) / 100
    const linesForVat =
      discountEuro > 0 ? kassaCartLinesPricedToGross(linesForVatBase, chargeTotal) : linesForVatBase
    const resolveLineVatAtCheckout = (line: (typeof billLines)[number]) =>
      resolveVatPercentForCartLine(
        line.product,
        freshVatLookup,
        tenantDefaultBtw,
        orderType,
        freshProductCategoryById,
        tenantCountry,
        line.choices,
        tenant,
      )
    const vatSplit = computeInclusiveVatSplitFromCart(linesForVat, resolveLineVatAtCheckout)
    if (Math.abs(vatSplit.grossTotal - chargeTotal) > 0.03) {
      console.warn('[kassa] btw-split vs mandtotaal mismatched', { split: vatSplit.grossTotal, total: chargeTotal })
    }
    const subtotal = vatSplit.subtotalExcl
    const tax = vatSplit.totalTax

    const receiptTable = kassaReceiptTableNumber(orderType, tableNumber)
    const customerTableLabel = receiptTable
      ? (() => {
          let lbl = t('kassaReceipt.tableLabel').replace(/\{number\}/g, receiptTable)
          if (dineInFloorZone === FLOOR_PLAN_ZONE_TERRACE) {
            lbl = `${lbl} (${t('kassaApp.floorZoneTerrace')})`
          }
          return lbl
        })()
      : null

    const orderPayload: Record<string, unknown> = {
      tenant_slug: tenant,
      kassa_client_uuid,
      customer_name: customerTableLabel ?? t('kassaApp.walkInCustomerName'),
      status: 'confirmed',
      payment_status: 'paid',
      payment_method: method === 'SPLIT'? 'SPLIT': method,
      order_type: orderType,
      customer_notes: customerTableLabel,
      subtotal: Math.round(subtotal * 100) / 100,
      tax: Math.round(tax * 100) / 100,
      total: chargeTotal,
      ...(discountEuro > 0 ? { discount_amount: discountEuro } : {}),
      kassa_staff_id: activeKassaStaff?.id ?? null,
      items: billLines.map((i, index) => {
        const priced = linesForVat[index] ?? i
        const row: Record<string, unknown> = {
          product_id: i.product.id,
          name: i.product.name,
          price: discountEuro > 0 ? priced.product.price : i.product.price,
          quantity: i.quantity,
          btw_percentage: resolveLineVatAtCheckout(i),
          options: (i.choices || []).map((c: { choiceName?: string; name?: string; price?: number }) => ({
            name: c.choiceName || c.name || '',
            price: discountEuro > 0 ? 0 : c.price || 0,
          })),
        }
        const lineNotes = kassaCartLineOrderNotes(i)
        if (lineNotes) row.notes = lineNotes
        if (
          kassaLineNoteTreatAsReceiptName(
            kassaCartLineOrderNotes(i),
            i.lineNoteAsReceiptName,
          )
        ) {
          row.receipt_heading_name = true
        }
        if (discountEuro > 0) row.line_total = kassaLineGrossEuro(priced)
        return row
      }),
      created_at: createdAt.toISOString(),
    }

    if (orderType === 'DINE_IN') {
      orderPayload.floor_plan_zone = tableNumber ? dineInFloorZone : FLOOR_PLAN_ZONE_INSIDE
    }
    if (orderType === 'DINE_IN' && tableNumber) {
      orderPayload.table_number = tableNumber
    }

    if (method === 'SPLIT' && splitAmounts) {
      orderPayload.payment_split_cash = Math.round(splitAmounts.cash * 100) / 100
      orderPayload.payment_split_card = Math.round(splitAmounts.card * 100) / 100
    }

    let holdLockUntilCartClears = false
    const dismissUnsavedReceipt = () => {
      clearSuccessAutoCloseTimer()
      setSuccessModalAutoCloseMs(undefined)
      clearLastOrderOnSuccessCloseRef.current = false
      setShowSuccessModal(false)
      setLastOrder(null)
      setCustomerDisplayThankYou(null)
    }

    showKlantschermThankYou(chargeTotal)

    const wantJetonQuickSuccessClose = method === 'JETON' && kassaJetonQuickSuccess
    clearLastOrderOnSuccessCloseRef.current = wantJetonQuickSuccessClose
    if (wantJetonQuickSuccessClose) {
      jetonQuickSuccessUiDismissedRef.current = false
      setSuccessModalAutoCloseMs(KASSA_JETON_QUICK_SUCCESS_MODAL_MS)
    }

    flushSync(() => {
      setLastOrder({
        orderNumber: 0,
        kassaClientUuid: kassa_client_uuid,
        checkoutReference: shortRef,
        items: sortKassaCartLinesByMenuCategory([...billLines], categories),
        total: chargeTotal,
        discountAmount: discountEuro > 0 ? discountEuro : undefined,
        discountPercent: discountEuro > 0 ? 20 : undefined,
        vatSplit: vatSplit.byRate.map((l) => ({
          rate: l.rate,
          baseExcl: l.baseExcl,
          tax: l.tax,
        })),
        subtotalExclVat: Math.round(subtotal * 100) / 100,
        totalTax: Math.round(tax * 100) / 100,
        paymentMethod: method,
        splitCash: method === 'SPLIT'? splitAmounts?.cash : undefined,
        splitCard: method === 'SPLIT'? splitAmounts?.card : undefined,
        orderType,
        tableNumber: receiptTable,
        floorPlanZone: receiptTable ? dineInFloorZone : undefined,
        createdAt,
        helpedByStaffName: activeKassaStaff?.name?.trim() || null,
      })
      setShowSuccessModal(true)
    })
    if (wantJetonQuickSuccessClose) {
      successAutoCloseTimerRef.current = window.setTimeout(() => {
        successAutoCloseTimerRef.current = null
        closeSuccessReceiptModalRef.current()
      }, KASSA_JETON_QUICK_SUCCESS_MODAL_MS)
    }
    playCashRegister()
    setTimeout(() => playSuccess(), 400)

    let tableSettleSuppressGen: number | undefined
    if (dineInSettleAtCheckout) {
      const settleSlot = tableOrderMapKey(
        dineInSettleAtCheckout.zone,
        dineInSettleAtCheckout.tblNr,
      )
      tableSettleSuppressGen = beginTableSlotClearSuppress(settleSlot)
      try {
        await persistOpenOrderRowToSupabase(
          dineInSettleAtCheckout.zone,
          dineInSettleAtCheckout.tblNr,
          [],
        )
      } catch (preClearErr) {
        console.warn('[kassa] pre-payment open table clear:', preClearErr)
      }
    }

    try {
    const insRes = await adminDb.insert(
      'orders',
      orderPayload as Record<string, unknown>,
      { tenantSlug: tenant, select: 'order_number'},
    )

    const insertedRow = (() => {
      if (!insRes.ok || insRes.data == null) return null
      const raw = insRes.data as unknown
      const row = (Array.isArray(raw) ? raw[0] : raw) as { order_number?: number } | undefined
      return row ?? null
    })()

    let allocatedOrderNumber = 0
    let queuedOffline = false

    const finishSuccessPath = () => {
      syncZReportAfterOrderSafe(tenant, createdAt.toISOString())
    }

    if (insRes.ok && insertedRow?.order_number != null) {
      allocatedOrderNumber = Number(insertedRow.order_number)
      finishSuccessPath()
    } else if (insRes.ok && insertedRow?.order_number == null) {
      allocatedOrderNumber = await fetchOrderNumberByKassaClientUuid(supabase, tenant, kassa_client_uuid)
      if (allocatedOrderNumber <= 0) {
        console.error('Kassa: insert OK but order_number not resolved', { insertedRow, kassa_client_uuid })
        dismissUnsavedReceipt()
        alert(`${t('kassaApp.orderPersistFailedTitle')}\n\n${t('kassaApp.orderPersistFailedBody')}`)
        return
      }
      finishSuccessPath()
    } else if (!insRes.ok && isDuplicateKassaClientViolation(insRes.error)) {
      allocatedOrderNumber = await fetchOrderNumberByKassaClientUuid(supabase, tenant, kassa_client_uuid)
      finishSuccessPath()
    } else if (
      !insRes.ok &&
      (insRes.status === 0 || insRes.status >= 500 || isLikelyOfflineOrNetworkPersistFailure(insRes.error))
    ) {
      const addToQueue = async () => {
        const queue = await mergeOfflineOrderQueues(tenant)
        if (
          !queue.some(
            (o: unknown) =>
              (o as { kassa_client_uuid?: string }).kassa_client_uuid === kassa_client_uuid,
          )
        ) {
          queue.push(orderPayload)
          await offlineDbSetOrderQueue(tenant, queue)
        }
        try {
          const reg = await navigator.serviceWorker?.ready
          if (reg && 'sync'in reg) {
            await (
              reg as ServiceWorkerRegistration & {
                sync: { register: (tag: string) => Promise<void> }
              }
            ).sync.register('vysion-offline-orders')
          }
        } catch {
          /* Background Sync niet ondersteund */
        }
      }
      if ('locks'in navigator) {
        await (navigator as Navigator & { locks: LockManager }).locks.request(
          `vysion_queue_${tenant}`,
          async () => {
            await addToQueue()
          },
        )
      } else {
        await addToQueue()
      }
      queuedOffline = true
      alert(`${t('kassaApp.offlineModeActive')}\n\n${t('kassaApp.offlineOrderQueuedAlert').replace('{ref}', shortRef)}`)
    } else {
      console.error('Kassa: admin order insert error:', insRes.error)
      dismissUnsavedReceipt()
      alert(
        `${t('kassaApp.orderPersistFailedTitle')}\n\n${t('kassaApp.orderPersistFailedBody')}${insRes.error ? `\n\n(${insRes.error})`: ''}`,
      )
      return
    }

    setLastOrder((prev) => {
      if (!prev || jetonQuickSuccessUiDismissedRef.current) return prev
      return {
        ...prev,
        orderNumber: allocatedOrderNumber,
        checkoutReference: queuedOffline ? shortRef : undefined,
      }
    })

    if (dineInSettleAtCheckout) {
      const cleared = await clearTableAfterPayment(
        dineInSettleAtCheckout.zone,
        dineInSettleAtCheckout.tblNr,
        { suppressGen: tableSettleSuppressGen },
      )
      if (!cleared) {
        console.error('[kassa] table not cleared after payment', dineInSettleAtCheckout)
        alert(
          `${t('kassaApp.orderPersistFailedTitle')}\n\nDe tafelmand kon niet worden gewist in de database — controleer openstaande tafels of probeer opnieuw.`,
        )
      }
    }

    holdLockUntilCartClears = true
    clearCart()
    setTableNumber('')
    setDineInFloorZone(FLOOR_PLAN_ZONE_INSIDE)
    void loadMenu({ silent: true })
    } catch (err) {
      console.error('Kassa: completePayment', err)
      dismissUnsavedReceipt()
      alert(`${t('kassaApp.orderPersistFailedTitle')}\n\n${t('kassaApp.orderPersistFailedBody')}`)
    } finally {
      if (!holdLockUntilCartClears) releasePayInFlight()
    }
  }

  const printReceipt = async (
    order: typeof lastOrder,
    opts?: {
      draft?: boolean
      /** Alleen nieuwe regels t.o.v. vorige toogbon (tafelmand). */
      barTableDelta?: boolean
      /** Na geslaagde print: watermerk bijwerken (Supabase pos_state). */
      barWatermarkCommit?: { slotKey: string; row: Record<string, number> }
      /**
       * Alleen bij draft: 1 = gele Bon-knop / toog-delta; 2 = tap op zaaknaam in header (zelfde volume als betaalde bon).
       * Betaalde bon: altijd 2 — dit veld wordt genegeerd.
       */
      draftCopies?: 1 | 2
      /** Standaard kassa; keuken bij «naar tafel»-delta. */
      receiptMode?: 'kassa' |  'keuken'
      /**
       * Extra BTW-bon na afrekenen. Raakt de paid-dedupe en lade niet.
       * Draft/toog/keuken blijven het bestaande pad.
       */
      vatInvoice?: boolean
      customerInvoice?: {
        name: string
        vatNumber: string
        addressLine: string
        postalCode: string
        city: string
      }
    },
  ) => {
    if (!order) {
      if (!kassaThermalPrintDisabled) {
        setThermalPrintBanner({
          variant: 'error',
          message: 'Geen bon om te printen. Sluit dit bericht en probeer opnieuw.',
        })
      }
      return
    }
    if (kassaThermalPrintDisabled) {
      if (opts?.barWatermarkCommit) {
        try {
          const { slotKey, row } = opts.barWatermarkCommit
          const st = loadBarBonWatermarks(tenant)
          st[slotKey] = row
          saveBarBonWatermarks(tenant, st)
        } catch {
          /* ignore */
        }
      }
      return true
    }
    const isVatInvoice = !!opts?.vatInvoice
    const isDraft = !!opts?.draft && !isVatInvoice
    const barKitchenDelta = !!opts?.barTableDelta
    const receiptMode = opts?.receiptMode ?? 'kassa'
    const receiptTableNr = kassaReceiptTableNumber(order.orderType, order.tableNumber)

    if (!isDraft && !isVatInvoice) {
      try {
        if (typeof window !== 'undefined') {
          const sk = kassaPaidReceiptDedupeStorageKey(tenant, order)
          if (window.sessionStorage.getItem(sk) === '1') return
        }
      } catch {
        /* sessionStorage onbereikbaar */
      }

      const key = kassaPaidReceiptGuardKey(order)
      const g = paidReceiptPrintGuardRef.current
      if (g.key !== key) {
        g.key = key
        g.printedOkOnce = false
        g.inFlight = false
      }
      if (g.printedOkOnce || g.inFlight) return
      g.inFlight = true
    } else if (isDraft) {
      if (!barKitchenDelta) {
        const g = draftReceiptPrintGuardRef.current
        const now = Date.now()
        if (g.inFlight) return
        if (now - g.lastOkAt < KASSA_DRAFT_RECEIPT_COOLDOWN_MS) return
        g.inFlight = true
      }
    }

    try {
    const fbVatRate = resolveTenantBtwPercentage(tenant, tenantInfo?.btw_percentage, 6)
    let receiptVatComputed = kassaReceiptVatFromPersistedOrder(order)
    if (!receiptVatComputed && order.items.length > 0) {
      let catsForVat = categories
      let prodsForVat = products
      try {
        invalidateMenuCategoriesCache(tenant)
        cache.invalidate(cacheKey('menu_products', tenant))
        const [freshCatsRaw, freshProdsRaw] = await Promise.all([
          getMenuCategories(tenant),
          getMenuProducts(tenant),
        ])
        catsForVat = dedupeCatalogById(freshCatsRaw.filter((c) => c.is_active))
        prodsForVat = dedupeCatalogById(freshProdsRaw.filter((p) => p.is_active))
        setCategories(catsForVat)
        setProducts(prodsForVat)
      } catch {
        /* offline: state snapshot */
      }
      receiptVatComputed = computeKassaReceiptVatFromCartLines(
        hydrateKassaCartItemsFromCatalog(order.items, prodsForVat),
        catsForVat,
        prodsForVat,
        tenantDefaultBtw,
        order.orderType,
        tenantCountry,
        tenant,
      )
    }
    const subtotal = receiptVatComputed
      ? receiptVatComputed.subtotalExcl
      : Math.round((order.total / (1 + fbVatRate / 100)) * 100) / 100
    const tax = receiptVatComputed
      ? receiptVatComputed.totalTax
      : Math.round((order.total - subtotal) * 100) / 100
    const receiptVatRows = receiptVatComputed?.byRate ?? []
    const orderTypeLabel =
      order.orderType === 'DINE_IN'
        ? ` ${t('kassaReceipt.orderTypeDineIn')}`
        : order.orderType === 'TAKEAWAY'
          ? ` ${t('kassaReceipt.orderTypeTakeaway')}`
          : ` ${t('kassaReceipt.orderTypeDelivery')}`
    const receiptRefDisplay = isDraft
      ? barKitchenDelta
        ? t('kassaReceipt.barToogReceiptRef')
        : t('kassaReceipt.draftReceiptRef')
      : order.checkoutReference ??
        (order.orderNumber > 0 ? String(order.orderNumber) : '—')

    const payLabel = isDraft
      ? t('kassaReceipt.draftNotPaid')
      : order.paymentMethod === 'SPLIT'
        ? t('kassaReceipt.paidSplit')
            .replace('{cash}', (order.splitCash ?? 0).toFixed(2))
            .replace('{card}', (order.splitCard ?? 0).toFixed(2))
        : order.paymentMethod === 'CASH'
          ? t('kassaApp.payCash')
          : order.paymentMethod === 'CARD'
            ? t('kassaApp.payCard')
            : order.paymentMethod === 'IDEAL'
              ? t('kassaApp.payIdeal')
              : t('kassaApp.payBancontact')

    const docTitle = `${t('kassaReceipt.receiptNo')}${receiptRefDisplay}`
    const bizName = escapeReceiptHtml(tenantInfo?.business_name || t('kassaApp.defaultBusinessName'))
    const dateStr = order.createdAt.toLocaleString(appLocaleToBcp47(locale), {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })

    const orderTypePlain =
      order.orderType === 'DINE_IN'
        ? t('kassaReceipt.orderTypeDineIn')
        : order.orderType === 'TAKEAWAY'
          ? t('kassaReceipt.orderTypeTakeaway')
          : t('kassaReceipt.orderTypeDelivery')

    const terraceSuffix =
      order.orderType === 'DINE_IN' && order.floorPlanZone === FLOOR_PLAN_ZONE_TERRACE
        ? `(${t('kassaApp.floorZoneTerrace')})`
        : ''

    const bonLines: string[] = []
    const receiptLines = sortKassaCartLinesByMenuCategory(
      kassaNameAccountReceiptDisplayItems(order),
      categories,
    )
    const sellerPostalCity = `${tenantInfo?.postal_code ?? ''} ${tenantInfo?.city ?? ''}`.trim()
    if (isVatInvoice) {
      const customer = opts?.customerInvoice
      const invoiceNumber = formatKassaVatInvoiceNumber(
        order.orderNumber,
        order.createdAt,
        order.checkoutReference,
      )
      const deliveryDate = order.createdAt.toLocaleDateString(appLocaleToBcp47(locale), {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
      const orderMeta = receiptTableNr
        ? `${orderTypePlain} | ${t('kassaReceipt.tablePrefix')} ${receiptTableNr}${terraceSuffix}`
        : orderTypePlain
      const invoiceItems = buildKassaVatInvoiceItemRows(receiptLines, (line) =>
        resolveVatPercentForCartLine(
          line.product,
          buildCategoryVatLookupForJurisdiction(categories, tenantCountry),
          tenantDefaultBtw,
          order.orderType,
          buildProductCategoryLookup(products),
          tenantCountry,
          line.choices,
          tenant,
        ),
      )
      bonLines.push(
        ...buildKassaVatInvoiceThermalLines({
          labels: {
            title: t('kassaReceipt.invoiceTitle'),
            deliveryDate: t('kassaReceipt.deliveryDate'),
            invoiceNo: t('kassaReceipt.invoiceNo'),
            sellerVat: t('kassaReceipt.sellerVatLabel'),
            customerHeading: t('kassaReceipt.customerHeading'),
            customerVat: t('kassaReceipt.customerVatLabel'),
            lineAmounts: t('kassaReceipt.vatLineAmounts'),
            totalExcl: t('kassaReceipt.totalExcl'),
            totalVat: t('kassaReceipt.totalVatAmount'),
            totalIncl: t('kassaReceipt.totalIncl'),
            vatRateSplit: t('kassaReceipt.vatRateDetail'),
          },
          sellerName: tenantInfo?.business_name || t('kassaApp.defaultBusinessName'),
          sellerAddress: tenantInfo?.address || undefined,
          sellerPostalCity: sellerPostalCity || undefined,
          sellerVat: tenantInfo?.btw_number || undefined,
          customer,
          invoiceNumber,
          deliveryDate,
          orderMeta,
          items: invoiceItems,
          rates: receiptVatRows.map((row) => ({
            rate: row.rate,
            baseExcl: row.baseExcl,
            tax: row.tax,
          })),
          totalExcl: subtotal,
          totalVat: tax,
          totalIncl: order.total,
          paidWith: `${t('kassaReceipt.paidWith')} ${payLabel}`,
        }),
      )
      if (order.helpedByStaffName) {
        bonLines.push(t('kassaReceipt.helpedBy').replace('{name}', order.helpedByStaffName))
      }
      if (tenantInfo?.website) bonLines.push(tenantInfo.website)
    } else {
    bonLines.push(tenantInfo?.business_name || t('kassaApp.defaultBusinessName'))
    if (tenantInfo?.address) bonLines.push(tenantInfo.address)
    if (sellerPostalCity) {
      bonLines.push(sellerPostalCity)
    }
    if (tenantInfo?.phone) bonLines.push(`${t('kassaReceipt.telPrefix')} ${tenantInfo.phone}`)
    bonLines.push('--------------------------------')
    if (isDraft) {
      if (barKitchenDelta) {
        bonLines.push(t('kassaReceipt.barToogBanner'))
        bonLines.push(t('kassaReceipt.barToogHint'))
      } else {
        bonLines.push(t('kassaReceipt.draftBanner'))
      }
      bonLines.push('--------------------------------')
    }
    bonLines.push(
      receiptTableNr
        ? `${orderTypePlain} | ${t('kassaReceipt.tablePrefix')} ${receiptTableNr}${terraceSuffix}`
        : orderTypePlain,
    )
    if (order.onAccountCustomerName) {
      bonLines.push(t('kassaNameAccount.receiptCustomer').replace('{name}', order.onAccountCustomerName))
    }
    if (receiptMode === 'kassa') {
      for (const headingNote of kassaDistinctCartLineNotesForReceipt(receiptLines)) {
        bonLines.push(headingNote)
      }
    }
    bonLines.push(`${t('kassaReceipt.receiptNo')}${receiptRefDisplay}  ${dateStr}`)
    bonLines.push('--------------------------------')
    if (order.onAccountReceiptShowProducts === false) {
      bonLines.push(t('kassaNameAccount.receiptPartialPaymentHint'))
      bonLines.push('--------------------------------')
    }
    for (const i of receiptLines) {
      const choicesTotal = (i.choices || []).reduce((s, c) => s + c.price, 0)
      const lineTotal = (i.product.price + choicesTotal) * i.quantity
      bonLines.push(`${i.quantity}x ${i.product.name}  EUR ${lineTotal.toFixed(2)}`)
      for (const c of i.choices || []) {
        bonLines.push(` + ${c.choiceName}${c.price > 0 ? ` EUR ${c.price.toFixed(2)}`: ''}`)
      }
      if (receiptMode === 'keuken') {
        const lineNote = kassaCartLineOrderNotes(i)
        if (lineNote) bonLines.push(` ! ${lineNote}`)
      } else {
        const lineNote = kassaCartLineNoteOnProductReceipt(i)
        if (lineNote) bonLines.push(` ! ${lineNote}`)
      }
    }
    if ((order.discountAmount ?? 0) > 0) {
      bonLines.push(
        `${t('kassaReceipt.discountLine').replace('{percent}', String(order.discountPercent ?? 20))}  EUR -${order.discountAmount!.toFixed(2)}`,
      )
    }
    bonLines.push('--------------------------------')
    bonLines.push(`${t('kassaReceipt.subtotal')}  EUR ${subtotal.toFixed(2)}`)
    if (receiptVatRows.length >= 1) {
      for (const row of receiptVatRows) {
        bonLines.push(
          `${t('kassaReceipt.vat').replace('{rate}', String(row.rate))}  EUR ${row.tax.toFixed(2)}`,
        )
      }
    } else {
      bonLines.push(`${t('kassaReceipt.vat').replace('{rate}', String(fbVatRate))}  EUR ${tax.toFixed(2)}`)
    }
    bonLines.push(`${t('kassaReceipt.total')}  EUR ${order.total.toFixed(2)}`)
    bonLines.push(`${t('kassaReceipt.paidWith')} ${payLabel}`)
    if (order.helpedByStaffName) {
      bonLines.push(t('kassaReceipt.helpedBy').replace('{name}', order.helpedByStaffName))
    }
    if (tenantInfo?.btw_number) {
      bonLines.push(t('kassaReceipt.businessVatLabel').replace('{vatNumber}', tenantInfo.btw_number))
    }
    bonLines.push(
      isDraft
        ? barKitchenDelta ? t('kassaReceipt.barToogFooter') : t('kassaReceipt.draftFooter')
        : t('kassaReceipt.thanks'),
    )
    if (tenantInfo?.website) bonLines.push(tenantInfo.website)
    }

    /** Kassa-lade alleen openen bij contante betaling — PIN/online hebben dat niet nodig. Voorlopige bon: nooit. */
    const isCash =
      !isDraft &&
      !isVatInvoice &&
      ['CASH', 'cash', 'CONTANT', 'contant'].includes(String(order.paymentMethod || ''))

    const paidCopies = 2
    const draftCopies = opts?.draftCopies === 2 ? 2 : 1
    /** Alleen voorlopige kassabon — betaalde bon + buddy-keuken blijven ongewijzigd. */
    const skipBuddyAfterKassaSlip =
      isDraft &&
      receiptMode === 'kassa' &&
      shouldSkipBuddyKitchenOnKassaDraftBon(tenantInfo)
    const printReceiptHeadingNames = buildKassaPrintAgentReceiptHeadingNames(
      receiptLines,
      receiptMode,
    )
    const printResult = await sendToVysionPrintAgent({
      winkelnaam: tenantInfo?.business_name || t('kassaApp.defaultBusinessName'),
      bonInhoud: bonLines.join('\n'),
      /** Draft: 1 = gele Bon / toog-delta; 2 = zaaknaam in header. Betaald (afrekenen): altijd 2. */
      copies: isVatInvoice ? 1 : isDraft ? draftCopies : paidCopies,
      openDrawer: isCash,
      receiptMode,
      ...(skipBuddyAfterKassaSlip ? { companionKitchen: false } : {}),
      reviewUrl: `https://www.vysion-kassa.com/shop/${tenant}/review`,
      /**
       * BTW-bon: géén orderData — anders bouwt de Print Agent een gewone kassabon
       * en verdwijnt de factuurtekst. Alleen bonInhoud (zelfde regels als de preview).
       */
      orderData: isVatInvoice
        ? undefined
        : {
            orderNumber: order.orderNumber,
            orderType: order.orderType,
            tableNumber: receiptTableNr || null,
            items: [
              ...receiptLines.map((i) => buildKassaPrintAgentOrderItem(i, receiptMode)),
              ...((order.discountAmount ?? 0) > 0
                ? [{
                    quantity: 1,
                    name: t('kassaReceipt.discountLine').replace('{percent}', String(order.discountPercent ?? 20)),
                    price: -Math.round(order.discountAmount! * 100) / 100,
                    choices: [] as { name: string; price: number }[],
                  }]
                : []),
            ],
            ...(printReceiptHeadingNames ? { receiptHeadingNames: printReceiptHeadingNames } : {}),
            subtotal,
            tax,
            total: order.total,
            paymentMethod: order.paymentMethod,
            ...(order.onAccountCustomerName ? { customerName: order.onAccountCustomerName } : {}),
            ...(receiptVatRows.length > 0
              ? {
                  vatLines: receiptVatRows.map((row) => ({
                    rate: row.rate,
                    tax: row.tax,
                  })),
                }
              : {}),
          },
      businessInfo: {
        name: tenantInfo?.business_name,
        address: tenantInfo?.address ?? undefined,
        postalCode: tenantInfo?.postal_code ?? undefined,
        city: tenantInfo?.city ?? undefined,
        phone: tenantInfo?.phone ?? undefined,
        vatNumber: tenantInfo?.btw_number ?? undefined,
        website: tenantInfo?.website ?? undefined,
        vatRate: receiptVatRows[0]?.rate ?? fbVatRate,
      },
    }, printAgentSendContext)

    /** Alleen bij Print-Agent-fout op PC: HTML voor noodafdruk. Tablet/kiosk: géén browser-print (Chrome → alleen PDF, kiosk valt om). */
    const receiptHtml = !printResult.ok
      ? isVatInvoice
        ? `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${escapeReceiptHtml(docTitle)}</title><style>${KASSA_PRINT_RECEIPT_STYLES}</style></head><body>
      ${bonLines.map((line) => `<div class="row"><span>${escapeReceiptHtml(line)}</span></div>`).join('')}
    </body></html>`
        : `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${escapeReceiptHtml(docTitle)}</title><style>${KASSA_PRINT_RECEIPT_STYLES}</style></head><body>
      <div class="center">
        <div class="bold big">${bizName}</div>
        ${tenantInfo?.address ? `<div class="small">${escapeReceiptHtml(tenantInfo.address)}</div>`: ''}
        ${tenantInfo?.postal_code || tenantInfo?.city ? `<div class="small">${escapeReceiptHtml(tenantInfo.postal_code ?? '')} ${escapeReceiptHtml(tenantInfo.city ?? '')}</div>`: ''}
        ${tenantInfo?.phone ? `<div class="small">${escapeReceiptHtml(t('kassaReceipt.telPrefix'))} ${escapeReceiptHtml(tenantInfo.phone)}</div>`: ''}
      </div>
      <div class="divider"></div>
      ${isDraft ? `<div class="center bold">${escapeReceiptHtml(barKitchenDelta ? t('kassaReceipt.barToogBanner') : t('kassaReceipt.draftBanner'))}</div>${barKitchenDelta ? `<div class="center small">${escapeReceiptHtml(t('kassaReceipt.barToogHint'))}</div>`: ''}<div class="divider-solid"></div>`: ''}
      <div class="center order-type">${escapeReceiptHtml(orderTypeLabel)}${receiptTableNr ? `<br/>${escapeReceiptHtml(t('kassaReceipt.tablePrefix'))} ${escapeReceiptHtml(receiptTableNr)}${escapeReceiptHtml(terraceSuffix)}`: ''}</div>
      ${
        receiptMode === 'kassa'
          ? kassaDistinctCartLineNotesForReceipt(
              sortKassaCartLinesByMenuCategory(order.items, categories),
            )
              .map((n) => `<div class="center bold big" style="margin-top:8px;">${escapeReceiptHtml(n)}</div>`)
              .join('')
          : ''
      }
      <div class="row small">
        <span>${escapeReceiptHtml(t('kassaReceipt.receiptNo'))}${escapeReceiptHtml(receiptRefDisplay)}</span>
        <span>${escapeReceiptHtml(dateStr)}</span>
      </div>
      <div class="divider-solid"></div>
      ${sortKassaCartLinesByMenuCategory(order.items, categories).map(i => {
        const choicesTotal = (i.choices || []).reduce((s, c) => s + c.price, 0)
        const lineTotal = (i.product.price + choicesTotal) * i.quantity
        const lineNote =
          receiptMode === 'keuken'
            ? kassaCartLineOrderNotes(i)
            : kassaCartLineNoteOnProductReceipt(i)
        return `<div class="row"><span>${i.quantity}x ${escapeReceiptHtml(i.product.name)}</span><span>€${lineTotal.toFixed(2)}</span></div>
        ${(i.choices || []).map(c => `<div class="row small" style="margin-left:15px;color:#666;"><span>+ ${escapeReceiptHtml(c.choiceName)}</span><span>${c.price > 0 ? '€'+ c.price.toFixed(2) : ''}</span></div>`).join('')}
        ${lineNote ? `<div class="row small" style="margin-left:15px;font-weight:bold;">! ${escapeReceiptHtml(lineNote)}</div>` : ''}`
      }).join('')}
      ${(order.discountAmount ?? 0) > 0 ? `<div class="row"><span>${escapeReceiptHtml(t('kassaReceipt.discountLine').replace('{percent}', String(order.discountPercent ?? 20)))}</span><span>-€${order.discountAmount!.toFixed(2)}</span></div>` : ''}
      <div class="divider-solid"></div>
      <div class="row"><span>${escapeReceiptHtml(t('kassaReceipt.subtotal'))}</span><span>€${subtotal.toFixed(2)}</span></div>
      ${
        receiptVatRows.length >= 1
          ? receiptVatRows
              .map(
                (l) =>
                  `<div class="row"><span>${escapeReceiptHtml(t('kassaReceipt.vat').replace('{rate}', String(l.rate)))}</span><span>€${l.tax.toFixed(2)}</span></div>`,
              )
              .join('')
          : `<div class="row"><span>${escapeReceiptHtml(t('kassaReceipt.vat').replace('{rate}', String(fbVatRate)))}</span><span>€${tax.toFixed(2)}</span></div>`
      }
      <div class="row total"><span>${escapeReceiptHtml(t('kassaReceipt.total'))}</span><span>€${order.total.toFixed(2)}</span></div>
      <div class="divider"></div>
      <div class="center small">${escapeReceiptHtml(t('kassaReceipt.paidWith'))} ${escapeReceiptHtml(payLabel)}</div>
      ${order.helpedByStaffName ? `<div class="divider"></div><div class="center bold">${t('kassaReceipt.helpedBy').replace('{name}', escapeReceiptHtml(order.helpedByStaffName))}</div>`: ''}
      <div class="divider"></div>
      <div class="center small">
        ${tenantInfo?.btw_number ? `${escapeReceiptHtml(t('kassaReceipt.businessVatLabel').replace('{vatNumber}', tenantInfo.btw_number))}<br/>`: ''}
        ${escapeReceiptHtml(isDraft ? (barKitchenDelta ? t('kassaReceipt.barToogFooter') : t('kassaReceipt.draftFooter')) : t('kassaReceipt.thanks'))}
        ${tenantInfo?.website ? `<br/>${escapeReceiptHtml(tenantInfo.website)}`: ''}
      </div>
    </body></html>`
        : ''

    flushSync(() => {
      if (printResult.ok) {
        if (printResult.delivery === 'cloud_queued') {
          setThermalPrintBanner({
            variant: 'success',
            message: t('kassaApp.cloudPrintQueuedBanner'),
          })
        } else {
          /** Zelfde op tablet/desktop: geen losse succes-toast — voorkomt verschillende UX per apparaat. */
          setThermalPrintBanner(null)
        }
      } else {
        setThermalPrintBanner({
          variant: 'error',
          message: `${t('kassaApp.printAgentFailedDebugTitle')}\n\n${printResult.error}\n\n${t('kassaApp.printAgentFailedDebugFooter')}`,
        })
        /** Zelfde nood-HTML overal; alleen bij Android geen browser-print bij „Doorgaan”. */
        setPrintAgentFallbackHtml(receiptHtml)
      }
    })
    if (printResult.ok) {
      if (isVatInvoice) {
        return true
      }
      if (!isDraft) {
        paidReceiptPrintGuardRef.current.printedOkOnce = true
        try {
          if (typeof window !== 'undefined') {
            window.sessionStorage.setItem(kassaPaidReceiptDedupeStorageKey(tenant, order), '1')
          }
        } catch {
          /* quota / private mode */
        }
      } else {
        if (!barKitchenDelta) {
          draftReceiptPrintGuardRef.current.lastOkAt = Date.now()
        }
        const commit = opts?.barWatermarkCommit
        if (commit?.slotKey) {
          try {
            const st = loadBarBonWatermarks(tenant)
            st[commit.slotKey] = commit.row
            saveBarBonWatermarks(tenant, st)
          } catch {
            /* ignore */
          }
        }
      }
      return
    }
    } catch (printErr: unknown) {
      const msg = printErr instanceof Error ? printErr.message : String(printErr)
      setThermalPrintBanner({
        variant: 'error',
        message: `Bonafdruk fout:\n\n${msg}`,
      })
    } finally {
      if (isVatInvoice) {
        /* BTW-bon: geen paid/draft-guard */
      } else if (!isDraft) paidReceiptPrintGuardRef.current.inFlight = false
      else if (!barKitchenDelta) draftReceiptPrintGuardRef.current.inFlight = false
    }
  }

  const jetonQuickAutoPrintKey =
    showSuccessModal &&
    kassaJetonQuickSuccess &&
    lastOrder?.paymentMethod === 'JETON'
      ? kassaPaidReceiptGuardKey(lastOrder)
      : null

  useEffect(() => {
    if (kassaThermalPrintDisabled) return
    if (!jetonQuickAutoPrintKey || !lastOrder) return
    if (autoPrintJetonQuickReceiptKeyRef.current === jetonQuickAutoPrintKey) return
    autoPrintJetonQuickReceiptKeyRef.current = jetonQuickAutoPrintKey
    void printReceipt(lastOrder)
  }, [jetonQuickAutoPrintKey, lastOrder, kassaThermalPrintDisabled, kassaJetonQuickSuccess])

  flushBarDeltaSlipRef.current = (zone, tblNr, fullTableLines, slipOpts) => {
    void (async () => {
      if (demoViewOnly || fullTableLines.length === 0) return
      const wantKitchen = slipOpts?.printKitchen === true
      const printKassaSlip = slipOpts?.printKassaSlip === true
      if (!wantKitchen && !printKassaSlip) return
      const slotKey = tableOrderMapKey(zone, tblNr)
      if (barDeltaSlotInflightRef.current[slotKey]) return
      barDeltaSlotInflightRef.current[slotKey] = true
      try {
        if (kassaThermalPrintDisabled) {
          const store = loadBarBonWatermarks(tenant)
          const rawPrev = store[slotKey]
          const prev =
            rawPrev != null && typeof rawPrev === 'object' && !Array.isArray(rawPrev)
              ? (rawPrev as Record<string, number>)
              : {}
          const { nextWatermark } = computeBarBonDelta(fullTableLines, prev)
          store[slotKey] = nextWatermark
          saveBarBonWatermarks(tenant, store)
          return
        }
        const store = loadBarBonWatermarks(tenant)
        const rawPrev = store[slotKey]
        const prev =
          rawPrev != null && typeof rawPrev === 'object' && !Array.isArray(rawPrev)
            ? (rawPrev as Record<string, number>)
            : {}
        const { deltaLines, nextWatermark } = computeBarBonDelta(fullTableLines, prev)
        if (deltaLines.length === 0) return

        const kitchenDeltaLines =
          wantKitchen && isLagoonKitchenScreenTenant(tenant)
            ? filterCartLinesForLagoonKitchen(deltaLines, categories)
            : deltaLines

        const draftSplit = computeInclusiveVatSplitFromCart(deltaLines, resolveCartLineVat)
        const deltaTotal = draftSplit.grossTotal
        const draftOrder: KassaLastOrderReceipt = {
          orderNumber: 0,
          items: sortKassaCartLinesByMenuCategory(deltaLines, categories),
          total: deltaTotal,
          vatSplit: draftSplit.byRate.map((l) => ({
            rate: l.rate,
            baseExcl: l.baseExcl,
            tax: l.tax,
          })),
          subtotalExclVat: draftSplit.subtotalExcl,
          totalTax: draftSplit.totalTax,
          paymentMethod: 'CARD',
          orderType: 'DINE_IN',
          tableNumber: tblNr,
          floorPlanZone:
            zone === FLOOR_PLAN_ZONE_TERRACE ? FLOOR_PLAN_ZONE_TERRACE : FLOOR_PLAN_ZONE_INSIDE,
          createdAt: new Date(),
          helpedByStaffName: activeKassaStaff?.name ?? null,
        }

        const watermarkCommit = { slotKey, row: nextWatermark }

        const commitWatermarkOnly = () => {
          try {
            const st = loadBarBonWatermarks(tenant)
            st[watermarkCommit.slotKey] = watermarkCommit.row
            saveBarBonWatermarks(tenant, st)
          } catch {
            /* ignore */
          }
        }

        let kitchenAvailable = false
        if (wantKitchen) {
          const health = await fetchPrintAgentHealth(printAgentSendContext)
          kitchenAvailable = printAgentHasDedicatedKitchenPrinter(health)
        }

        if (wantKitchen && kitchenAvailable && kitchenDeltaLines.length > 0) {
          const kitchenSplit = computeInclusiveVatSplitFromCart(kitchenDeltaLines, resolveCartLineVat)
          const kitchenDraftOrder: KassaLastOrderReceipt = {
            ...draftOrder,
            items: sortKassaCartLinesByMenuCategory(kitchenDeltaLines, categories),
            total: kitchenSplit.grossTotal,
            vatSplit: kitchenSplit.byRate.map((l) => ({
              rate: l.rate,
              baseExcl: l.baseExcl,
              tax: l.tax,
            })),
            subtotalExclVat: kitchenSplit.subtotalExcl,
            totalTax: kitchenSplit.totalTax,
          }
          await printReceipt(kitchenDraftOrder, {
            draft: true,
            barTableDelta: true,
            receiptMode: 'keuken',
            barWatermarkCommit: printKassaSlip ? undefined : watermarkCommit,
          })
        } else if (wantKitchen && !kitchenAvailable) {
          commitWatermarkOnly()
        } else if (wantKitchen && kitchenAvailable && kitchenDeltaLines.length === 0) {
          if (!printKassaSlip) commitWatermarkOnly()
        }

        if (printKassaSlip) {
          await printReceipt(draftOrder, {
            draft: true,
            barTableDelta: true,
            receiptMode: 'kassa',
            barWatermarkCommit: watermarkCommit,
          })
        }
      } catch {
        /* mand staat opgeslagen; print optioneel */
      } finally {
        delete barDeltaSlotInflightRef.current[slotKey]
      }
    })()
  }

  /**
   * Gele bon: altijd volledige mand/kar op de bon (incl. hele tafel).
   * Bij dine-in+tafel: na geslaagde print watermerk = volledige stand, zodat «Naar tafel» alleen nog delta print.
   */
  const printDraftBonFromCart = async (opts?: { draftCopies?: 1 | 2 }) => {
    if (draftBonLineItems.length === 0) return
    if (kassaThermalPrintDisabled) return
    try {
      setDraftBonPrinting(true)
      playClick()

      let watermarkCommit: { slotKey: string; row: Record<string, number> } | undefined
      if (orderType === 'DINE_IN') {
        const tblNr = String(tableNumber ?? '').trim()
        if (tblNr !== '') {
          try {
            const slotKey = tableOrderMapKey(dineInFloorZone, tblNr)
            const { nextWatermark } = computeBarBonDelta(draftBonLineItems, {})
            watermarkCommit = { slotKey, row: nextWatermark }
          } catch {
            /* geen watermark-bijwerk bij bereken-fout — bon mag wél printen */
          }
        }
      }

      const draftVatLines =
        ticketDiscount.discount > 0
          ? kassaCartLinesPricedToGross(draftBonLineItems, payableTotal)
          : draftBonLineItems
      const draftSplit = computeInclusiveVatSplitFromCart(draftVatLines, resolveCartLineVat)
      const draftOrder: KassaLastOrderReceipt = {
        orderNumber: 0,
        items: sortKassaCartLinesByMenuCategory(draftBonLineItems, categories),
        total: payableTotal,
        discountAmount: ticketDiscount.discount > 0 ? ticketDiscount.discount : undefined,
        discountPercent: ticketDiscount.discount > 0 ? 20 : undefined,
        vatSplit: draftSplit.byRate.map((l) => ({
          rate: l.rate,
          baseExcl: l.baseExcl,
          tax: l.tax,
        })),
        subtotalExclVat: draftSplit.subtotalExcl,
        totalTax: draftSplit.totalTax,
        paymentMethod: 'CARD',
        orderType,
        tableNumber: kassaReceiptTableNumber(orderType, tableNumber),
        floorPlanZone: orderType === 'DINE_IN' && tableNumber ? dineInFloorZone : undefined,
        createdAt: new Date(),
        helpedByStaffName: activeKassaStaff?.name ?? null,
      }

      await printReceipt(draftOrder, {
        draft: true,
        draftCopies: opts?.draftCopies ?? 1,
        ...(watermarkCommit ? { barWatermarkCommit: watermarkCommit } : {}),
      })
    } finally {
      setDraftBonPrinting(false)
    }
  }

  const printStaffClockSalesSummary = async () => {
    if (!staffClockSummary) return
    if (kassaThermalPrintDisabled) return
    playClick()
    const s = staffClockSummary
    const biz = tenantInfo
      ? {
          name: tenantInfo.business_name,
          address: tenantInfo.address,
          postalCode: tenantInfo.postal_code,
          city: tenantInfo.city,
          phone: tenantInfo.phone,
          email: tenantInfo.email,
          btw_number: tenantInfo.btw_number,
        }
      : undefined
    const introLine = t('staffClock.summaryIntro').replace('{name}', s.staffName)
    const printedLine = t('staffClock.summaryReceiptPrinted').replace(
      '{date}',
      new Date().toLocaleString(appLocaleToBcp47(locale), {
        day: '2-digit',
        month: '2-digit',
        year: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    )
    await printStaffSalesSummaryReceipt({
      business: biz,
      labels: {
        docTitle: `${t('staffClock.summaryTitle')} — ${s.staffName}`,
        heading: t('staffClock.summaryTitle'),
        introLine,
        totalLabel: t('staffClock.summaryTotalLabel'),
        orderCountLine: t('staffClock.summaryOrderCount').replace('{count}', String(s.orderCount)),
        columnAmount: t('staffClock.summaryAmount'),
        noOrdersLine: t('staffClock.noOrdersToday'),
        printedLine,
      },
      total: s.total,
      orders: s.orders,
      staffName: s.staffName,
      summaryHeading: t('staffClock.summaryTitle'),
      introLine,
      printedLine,
    })
  }

  const performLogout = () => {
    if (demoViewOnly) {
      clearPublicDemoSession()
      window.location.replace(`/shop/${tenant}/admin/kassa?demo=bekijk`)
      return
    }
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

  const staffClockErrorText = (code: string) => {
    const key = `staffClock.errors.${code}`
    const msg = t(key)
    return msg === key ? t('staffClock.errors.unknown') : msg
  }

  const loadStaffClockList = useCallback(async (opts?: { background?: boolean }) => {
    const background = opts?.background === true
    if (!background) setStaffClockListLoading(true)
    try {
      const res = await authFetch(`/api/kassa/staff-clock?tenant_slug=${encodeURIComponent(tenant)}`, {
        cache: 'no-store',
      })
      const data = (await res.json()) as {
        ok?: boolean
        error?: string
        staff?: { id: string; name: string; hasOpenSession: boolean }[]
      }
      if (res.ok && data.ok && data.staff) {
        setKassaStaffClockEnabled(true)
        setStaffClockList(data.staff)
      } else if (res.status === 403 && data.error === 'disabled') {
        setKassaStaffClockEnabled(false)
        if (!background) setStaffClockList([])
      } else if (!background) {
        setStaffClockList([])
      }
    } catch {
      if (!background) setStaffClockList([])
    } finally {
      if (!background) setStaffClockListLoading(false)
      setStaffClockListHydrated(true)
    }
  }, [tenant])

  useEffect(() => {
    if (demoViewOnly) {
      setStaffClockListHydrated(true)
      return
    }
    setStaffClockListHydrated(false)
    void loadStaffClockList({ background: true })
  }, [tenant, demoViewOnly, loadStaffClockList])

  const openStaffSalesPickModal = useCallback(() => {
    if (staffClockSummary && isTheLagoonTenant(tenant)) return
    playClick()
    staffClockPinReqGen.current += 1
    setStaffClockBusy(false)
    setStaffClockOpen(false)
    setStaffClockQuickFocus(null)
    setStaffClockPinModal(null)
    setStaffClockPinInput('')
    setStaffClockPinError(null)
    setStaffSalesPickOpen(true)
    void loadStaffClockList({ background: staffClockList.length > 0 })
  }, [loadStaffClockList, staffClockList.length, staffClockSummary, tenant])

  lagoonNameGateRef.current = () => {
    if (!isTheLagoonTenant(tenant) || demoViewOnly || !kassaStaffClockEnabled) return false
    if (staffClockSummary) return true
    const clockedInIds = staffClockList.filter((s) => s.hasOpenSession).map((s) => s.id)
    if (
      staffClockListHydrated &&
      activeStaffHydrated &&
      lagoonEveningPickIsCurrent(tenant, activeKassaStaff?.id, clockedInIds)
    ) {
      return false
    }
    openStaffSalesPickModal()
    return true
  }

  const openStaffClockModal = (quickFocus?: 'in' | 'out') => {
    playClick()
    staffClockPinReqGen.current += 1
    setStaffSalesPickOpen(false)
    setStaffClockBusy(false)
    setStaffClockQuickFocus(quickFocus ?? null)
    setStaffClockOpen(true)
    setStaffClockPinModal(null)
    setStaffClockPinInput('')
    setStaffClockPinError(null)
    void loadStaffClockList({ background: staffClockList.length > 0 })
  }

  const submitStaffClockPin = async () => {
    const modal = staffClockPinModal
    if (!modal) return
    const pin = staffClockPinInput.trim()
    if (!pin) {
      playClick()
      setStaffClockPinError(t('staffClock.pinRequired'))
      return
    }
    const reqGen = ++staffClockPinReqGen.current
    setStaffClockBusy(true)
    setStaffClockPinError(null)
    try {
      const res = await authFetch('/api/kassa/staff-clock', {
        method: 'POST',
        body: JSON.stringify({
          tenant_slug: tenant,
          staff_id: modal.staffId,
          pin,
          action: modal.action,
        }),
      })
      let data: {
        ok?: boolean
        error?: string
        staffName?: string
        summary?: { total: number; order_count: number; orders: { order_number: number; total: number }[] }
      }
      try {
        data = (await res.json()) as typeof data
      } catch {
        if (staffClockPinReqGen.current !== reqGen) return
        setStaffClockPinError(t('staffClock.errors.server'))
        return
      }
      if (staffClockPinReqGen.current !== reqGen) return
      if (data.ok) {
        playSuccess()
        if (isTheLagoonTenant(tenant)) {
          if (modal.action === 'in') {
            flushSync(() => {
              setStaffClockPinModal(null)
              setStaffClockPinInput('')
              setActiveKassaStaff({ id: modal.staffId, name: modal.staffName })
              writeLagoonEveningStaffPick(tenant, modal.staffId)
            })
          } else if (modal.action === 'out') {
            const summaryPayload = data.summary ?? {
              total: 0,
              order_count: 0,
              orders: [] as { order_number: number; total: number }[],
            }
            flushSync(() => {
              setStaffClockPinModal(null)
              setStaffClockPinInput('')
              setStaffClockOpen(false)
              setStaffClockQuickFocus(null)
              setStaffSalesPickOpen(false)
              if (activeKassaStaff?.id === modal.staffId) {
                setActiveKassaStaff(null)
              }
              setStaffClockSummary({
                staffName: data.staffName || modal.staffName,
                total: summaryPayload.total,
                orderCount: summaryPayload.order_count,
                orders: summaryPayload.orders || [],
              })
            })
          } else {
            setStaffClockPinModal(null)
            setStaffClockPinInput('')
          }
        } else {
          setStaffClockPinModal(null)
          setStaffClockPinInput('')
          if (modal.action === 'out' && activeKassaStaff?.id === modal.staffId) {
            setActiveKassaStaff(null)
          }
          if (modal.action === 'out' && data.summary !== undefined) {
            setStaffClockSummary({
              staffName: data.staffName || modal.staffName,
              total: data.summary.total,
              orderCount: data.summary.order_count,
              orders: data.summary.orders || [],
            })
          }
        }
        void loadStaffClockList({ background: true })
      } else {
        playClick()
        setStaffClockPinError(staffClockErrorText(data.error || 'unknown'))
      }
    } catch {
      if (staffClockPinReqGen.current !== reqGen) return
      setStaffClockPinError(t('staffClock.errors.server'))
    } finally {
      if (staffClockPinReqGen.current === reqGen) {
        setStaffClockBusy(false)
      }
    }
  }

  const startStaffSales = (s: { id: string; name: string }) => {
    if (isTheLagoonTenant(tenant)) writeLagoonEveningStaffPick(tenant, s.id)
    flushSync(() => {
      staffClockPinReqGen.current += 1
      setStaffClockBusy(false)
      setActiveKassaStaff({ id: s.id, name: s.name })
      setKassaZoneTab(null)
      setStaffSalesPickOpen(false)
      setStaffClockOpen(false)
      setStaffClockQuickFocus(null)
      setStaffClockPinModal(null)
      setStaffClockPinInput('')
      setStaffClockPinError(null)
    })
    try {
      playSuccess()
    } catch {
      /* geluid optioneel — modal moet altijd dicht */
    }
  }

  const hasAnyStaffClockedIn = useMemo(
    () => staffClockList.some((s) => s.hasOpenSession),
    [staffClockList]
  )
  const showKassaStaffClockButton = useMemo(
    () => kassaStaffClockEnabled && !demoViewOnly,
    [kassaStaffClockEnabled, demoViewOnly],
  )

  const quickMenuAllowedSubmenuIds = useMemo(
    () => new Set(filteredHamburgerModules.flatMap((m) => m.items.map((i) => i.id))),
    [filteredHamburgerModules],
  )

  const kassaQuickMenuActions = useMemo(
    () =>
      [
        {
          key: 'addCategory',
          labelKey: 'kassaApp.quickMenuAddCategory',
          kind: 'nav'as const,
          href: `${baseUrl}/categorieen`,
          submenuId: 'sm_kassa_categorieen',
        },
        {
          key: 'addProduct',
          labelKey: 'kassaApp.quickMenuAddProduct',
          kind: 'nav'as const,
          href: `${baseUrl}/producten`,
          submenuId: 'sm_kassa_producten',
        },
        {
          key: 'clockIn',
          labelKey: 'kassaApp.quickMenuClockIn',
          kind: 'clock' as const,
          clockAction: 'in' as const,
          submenuId: 'sm_personeel_inuitklokken',
          requireStaffClock: true,
        },
        {
          key: 'clockOut',
          labelKey: 'kassaApp.quickMenuClockOut',
          kind: 'clock' as const,
          clockAction: 'out' as const,
          submenuId: 'sm_personeel_inuitklokken',
          requireStaffClock: true,
        },
        {
          key: 'sales',
          labelKey: 'kassaApp.quickMenuSales',
          kind: 'nav'as const,
          href: `${baseUrl}/verkoop`,
          submenuId: 'sm_rpt_verkoop',
        },
        {
          key: 'online',
          labelKey: 'kassaApp.quickMenuOnlineToggle',
          kind: 'nav'as const,
          href: `${baseUrl}/online-status`,
          submenuId: 'sm_online_status',
        },
        {
          key: 'onAccount',
          labelKey: 'kassaOnAccount.title',
          kind: (kassaNameAccountV2 ? 'onAccount' : 'nav') as 'nav' | 'clock' | 'onAccount',
          href: kassaNameAccountV2 ? undefined : `${baseUrl}/op-rekening`,
          submenuId: 'sm_kassa_op_rekening',
        },
        {
          key: 'shopProfile',
          labelKey: 'kassaApp.quickMenuShopProfile',
          kind: 'nav'as const,
          href: `${baseUrl}/profiel`,
          submenuId: 'sm_web_profiel',
        },
        {
          key: 'openDrawer',
          labelKey: 'kassaApp.quickMenuOpenDrawer',
          kind: 'drawer' as const,
        },
        {
          key: 'orders',
          labelKey: 'kassaApp.quickMenuOrders',
          kind: 'nav'as const,
          href: `${baseUrl}/bestellingen`,
          submenuId: 'sm_orders_bestellingen',
        },
      ],
    [baseUrl, kassaNameAccountV2],
  )

  const isKassaQuickMenuActionEnabled = useCallback(
    (action: (typeof kassaQuickMenuActions)[number]) => {
      if (action.kind === 'drawer') {
        return !demoViewOnly
      }
      if ('requireStaffClock'in action && action.requireStaffClock && !showKassaStaffClockButton) {
        return false
      }
      if (!('submenuId' in action) || !action.submenuId) return false
      return quickMenuAllowedSubmenuIds.has(action.submenuId)
    },
    [quickMenuAllowedSubmenuIds, showKassaStaffClockButton, demoViewOnly],
  )

  const showSidebarOpRekeningButton = useMemo(
    () =>
      isTheLagoonTenant(tenant) &&
      kassaNameAccountV2 &&
      !demoViewOnly &&
      quickMenuAllowedSubmenuIds.has('sm_kassa_op_rekening'),
    [tenant, kassaNameAccountV2, demoViewOnly, quickMenuAllowedSubmenuIds],
  )

  const openNameAccountModalFromSidebar = useCallback(() => {
    playClick()
    prefetchKassaNameTabs(tenant)
    setShowNameAccountModal(true)
  }, [tenant])

  const kassaSxgaInlineBtnLabelClass = kassaSxgaDenseTiles
    ? KASSA_SXGA_INLINE_BTN_LABEL
    : 'text-[11px] font-medium leading-tight tracking-[0.01em] sm:text-xs'

  const kassaQuickMenuPanelBtnClass = useCallback(
    (enabled: boolean) =>
      [
        `flex w-full min-h-[2.5rem] min-w-0 items-center justify-center overflow-hidden whitespace-normal break-words px-1 py-1 text-center ${kassaSxgaInlineBtnLabelClass} sm:min-h-[2.65rem]`,
        kassaPosLuxury
          ? blonkysFlatButtons
            ? blonkysSpeelsQuickMenuPanelButtonClass()
            : kassaPosQuickMenuPanelButtonClass(posChrome)
          : kassaClassicDark
            ? `rounded-xl ${KASSA_CLASSIC_ACTION_BTN_FACE} active:brightness-95`
            : `rounded-xl ${KASSA_LIGHT_BTN_FACE} ${KASSA_POS_QUICK_MENU_LIFT_SHADOW} hover:brightness-110 active:brightness-90`,
        !enabled
          ? kassaLight
            ? 'pointer-events-none'
            : 'pointer-events-none opacity-40'
          : '',
      ].join(' '),
    [kassaPosLuxury, kassaClassicDark, kassaLight, posChrome, blonkysFlatButtons, kassaSxgaInlineBtnLabelClass],
  )
  const paymentMethodOptions = useMemo<KassaPayOption[]>(
    () => [
      { method: 'CASH', label: t('kassaApp.payCash'), icon: '', color: '#10b981'},
      { method: 'CARD', label: t('kassaApp.payCard'), icon: '', color: '#3b82f6'},
      { method: 'IDEAL', label: t('kassaApp.payIdeal'), icon: '', color: '#ec4899'},
      { method: 'BANCONTACT', label: t('kassaApp.payBancontact'), icon: '', color: '#f59e0b'},
    ],
    [t],
  )

  // ── Geluid activatie scherm (exact donor) — toon elke sessie ───────────
  if (showSoundActivation && !soundActivated && !demoViewOnly) {
    return <KassaSoundActivationScreen ui={ui} onActivate={activateSound} />
  }

  const kassaDarkHeaderBtnShell = kassa15InchLayoutChrome
    ? 'inline-flex shrink-0 touch-manipulation items-center justify-center whitespace-nowrap font-semibold transition-colors min-h-[2.55rem] px-3.5 py-2'
    : 'inline-flex shrink-0 touch-manipulation items-center justify-center whitespace-nowrap font-semibold transition-colors min-h-[2.65rem] px-4 py-2 sm:min-h-[2.85rem] sm:px-[1.2rem] sm:py-2.5'

  const kassaHeaderQuickLinkShell = kassa15InchLayoutChrome
    ? 'inline-flex shrink-0 touch-manipulation items-center justify-center whitespace-nowrap font-semibold transition-colors min-h-[2.55rem] px-3.5 py-2'
    : 'inline-flex shrink-0 touch-manipulation items-center justify-center whitespace-nowrap font-semibold transition-colors min-h-[2.65rem] px-4 py-2 sm:min-h-[2.85rem] sm:px-[1.2rem] sm:py-2.5'

  const kassaHeaderQuickLinkLabelClass = kassaLight
    ? KASSA_LIGHT_HEADER_LINK_LABEL
    : kassaSxgaDenseTiles
      ? KASSA_SXGA_HEADER_QUICK_LINK_LABEL
      : 'whitespace-nowrap text-[11px] leading-snug sm:text-xs'

  const kassaSpeelsTopChromeTextClass =
    kassaPosLuxury && posChrome === 'speels' ? KASSA_SPEELS_TOP_CHROME_BTN_CLASS : ''

  const headerQuickLinkBtnClass = kassa15InchLayoutChrome
    ? `${kassaHeaderQuickLinkShell} ${
        kassaPosLuxury
          ? `${kassaPosButtonClass(false, posChrome)} ${kassaSpeelsTopChromeTextClass}`
          : kassaLight
            ? KASSA_LIGHT_BTN_FACE
            : kassaClassicDark
              ? KASSA_CLASSIC_BTN_FACE
              : 'rounded-xl bg-[#3C4D6B] font-bold text-white'
      } rounded-lg ${kassaLight ? '' : 'text-[11px] sm:text-xs'}`
    : kassaPosLuxury
    ? `${kassaHeaderQuickLinkShell} ${kassaPosButtonClass(false, posChrome)} ${kassaSpeelsTopChromeTextClass}`
    : kassaLight
      ? KASSA_LIGHT_HEADER_QUICK_LINK_BTN
      : kassaClassicDark
        ? KASSA_CLASSIC_HEADER_QUICK_LINK_BTN
        : KASSA_HEADER_QUICK_LINK_BTN

  const kassaAzertyOskHeaderFaceClass = (keyboardPinned: boolean) => {
    if (kassaPosLuxury) {
      return `${kassaDarkHeaderBtnShell} ${kassaPosButtonClass(keyboardPinned, posChrome)} ${kassaSpeelsTopChromeTextClass}`
    }
    return keyboardPinned
      ? kassaLight
        ? KASSA_LIGHT_BTN_FACE_ON
        : KASSA_CLASSIC_BTN_FACE_ON
      : kassaLight
        ? KASSA_LIGHT_BTN_FACE
        : KASSA_CLASSIC_BTN_FACE
  }

  const kassaIpadTabletChrome = kassaTabletViewportChrome
  const kassaMenuClassicGridCols = kassaActiveChromeTokens.menuClassicGridCols
  const kassaDefaultMenuGridColsClass = kassaDefaultMenuGridTailwindCols(kassaIpadMenuGridCap)
  const kassaViewportChromeTokens = kassaActiveChromeTokens
  const kassaRootChromeStyle = kassaViewportChromeCssVars(
    kassaViewportChromeTokens,
  ) as React.CSSProperties
  const kassaSidebarFooterLeftCol = kassaWide1024Chrome
    ? KASSA_SIDEBAR_FOOTER_LEFT_COL_WIDE1024
    : kassa15InchLayoutChrome
      ? KASSA_SIDEBAR_FOOTER_LEFT_COL_WIDE15
      : KASSA_SIDEBAR_FOOTER_LEFT_COL

  const cartLineQtyBtnCompact = kassaWide1024Chrome
    ? true
    : kassa15InchLayoutChrome
      ? false
      : kassaCompactChrome && kassaSidebarFooterTier === 'dense'
  const kassaWide15CartLineShell = kassaWide15Chrome
    ? 'min-h-[4.25rem] gap-2.5 !p-2.5'
    : kassaWide1024Chrome
      ? 'min-h-0 gap-1.5 !p-2'
      : ''
  const kassaWide15CartQtyExtra = kassaWide15Chrome
    ? 'h-9 w-9 min-h-9 min-w-9 text-base'
    : ''
  const kassaWide1024CartThumbClass = kassaWide1024Chrome
    ? kassaAppearanceDark
      ? `${KASSA_POS_CART_THUMB_SHELL} h-9 w-9`
      : 'h-10 w-10 rounded-lg flex-shrink-0'
    : ''

  const kassaSidebarRowGapClass = kassaAppearanceDark
    ? kassaWide1024Chrome
      ? 'gap-1'
      : kassa15InchLayoutChrome
        ? 'gap-1.5'
        : kassaCompactChrome
          ? 'gap-2'
          : 'gap-4'
    : 'gap-1.5'

  const kassaSidebarFooterBtnFlexClass = 'flex items-center justify-center'

  const kassaSidebarFloorZoneTouchClass = kassaWide1024Chrome
    ? KASSA_WIDE1024_SIDEBAR_BTN_TOUCH
    : kassaFloorZoneButtonTouchClass(kassaChromeDensity)
  const kassaSidebarOrderTypeTouchClass = kassaWide1024Chrome
    ? KASSA_WIDE1024_SIDEBAR_BTN_TOUCH
    : kassaOrderTypeButtonTouchClass(kassaChromeDensity)
  const kassaSidebarFooterBtnMinHClass = kassaWide1024Chrome
    ? KASSA_WIDE1024_FOOTER_BTN_TOUCH
    : kassaFooterActionTouchMinHClass(
        kassaChromeDensity,
        kassaSidebarFooterTier === 'dense',
      )
  const kassaSidebarPairBtnMinH = kassaWide1024Chrome
    ? KASSA_WIDE1024_SIDEBAR_PAIR_BTN_MIN_H
    : KASSA_SIDEBAR_PAIR_BTN_MIN_H

  const kassaSidebarActionLabelClass =
    kassaAppearanceDark && kassaWide1024Chrome
      ? 'text-center text-[11px] font-semibold leading-tight tracking-[0.02em]'
      : kassaAppearanceDark && kassa15InchLayoutChrome
      ? 'text-center text-[15px] font-semibold leading-none tracking-[0.02em]'
      : kassaAppearanceDark && kassaSxgaDenseTiles
        ? KASSA_SXGA_SIDEBAR_ACTION_LABEL
      : kassaAppearanceDark && kassaCompactChrome
      ? 'text-center text-[11px] font-medium leading-tight tracking-[0.02em]'
      : kassaAppearanceDark
        ? `text-center ${KASSA_SIDEBAR_FOOTER_BTN_LABEL}`
        : kassaLight
          ? KASSA_LIGHT_SIDEBAR_ACTION_LABEL
          : 'text-center text-xs font-bold leading-tight sm:text-sm'

  /** Snel menu + Num pad op 15″ — één regel; XGA 1024 mag wrappen in smallere kolom. */
  const kassaSidebarFooterLeftLabelClass = kassaWide1024Chrome
    ? `${kassaSidebarActionLabelClass} max-w-full whitespace-normal break-words leading-tight`
    : kassa15InchLayoutChrome
      ? `${kassaSidebarActionLabelClass} whitespace-nowrap`
      : kassaSidebarActionLabelClass

  /** Zelfde typografie als Num pad / BTW-bon; Op rekening mag wrappen. */
  const kassaSidebarPairLabelClass = `max-w-full whitespace-normal break-words px-2 ${kassaSidebarActionLabelClass}`

  const kassaLightOrderTypeButtonSizeClass = kassaCompactChrome
    ? 'min-h-[38px] px-2 py-2'
    : 'min-h-[36px] px-2 py-2.5'

  const kassaLightOrderTypeButtonClass = (selected: boolean) =>
    `flex min-w-0 flex-1 flex-col items-center justify-center text-center rounded-lg font-bold transition-colors active:brightness-95 ${kassaLightOrderTypeButtonSizeClass} ${
      kassaLight ? KASSA_LIGHT_ORDER_TYPE_LABEL : 'text-sm'
    } ${
      kassaLight
        ? selected
          ? KASSA_LIGHT_ORDER_TYPE_BTN_FACE_ON
          : `shadow-sm ring-1 ring-black/15 ${KASSA_LIGHT_ORDER_TYPE_BTN_FACE}`
        : kassaClassicDark
          ? selected
            ? KASSA_CLASSIC_ACTION_BTN_FACE_ON
            : KASSA_CLASSIC_ACTION_BTN_FACE
        : selected
          ? 'bg-[#58CCFF] text-[#063042] hover:bg-[#47c6fe]'
          : 'bg-[#2a3548] text-white/75 hover:bg-[#354158]'
    }`

  const kassaSpeelsSidebarChromeButtonClass = (selected: boolean) => {
    const shell = `flex min-w-0 flex-1 flex-col items-center justify-center text-center px-2 ${kassaSidebarOrderTypeTouchClass}`
    return `${shell} ${kassaSpeelsOrderTypeButtonClass(selected)}`
  }

  const kassaPosOrderTypeButtonClass = (selected: boolean) => {
    if (kassaLayout === 'speels') return kassaSpeelsSidebarChromeButtonClass(selected)
    return kassaLightOrderTypeButtonClass(selected)
  }

  const kassaLagoonSidebarMaxHClass =
    kassaChromeDensity === 'wide15'
      ? 'max-h-[3.5rem]'
      : kassaChromeDensity === 'sxga'
        ? 'max-h-[3.25rem]'
        : 'max-h-[3rem]'

  /** Ter plaatse / Afhalen / Levering. */
  const kassaLagoonMatchOrderTypeBtnClass = (selected: boolean) =>
    `${kassaPosOrderTypeButtonClass(selected)} ${kassaLagoonSidebarMaxHClass}`

  /** Snel menu, Num pad, Op rekening — grijs chrome,zelfde gloss als Afrekenen (zonder sweep). */
  const kassaLagoonSidebarUtilityBtnClass = (selected: boolean) => {
    const shell = `flex min-w-0 flex-1 flex-col items-center justify-center text-center px-2 ${kassaSidebarOrderTypeTouchClass}`
    if (kassaLayout === 'speels') {
      return `${shell} ${kassaSpeelsGrayUtilityButtonClass(selected)} ${kassaLagoonSidebarMaxHClass}`
    }
    return `${shell} ${kassaLightOrderTypeButtonClass(selected)} ${kassaLagoonSidebarMaxHClass}`
  }

  const kassaSidebarZoneLabelClass =
    kassaAppearanceDark && kassaWide1024Chrome
      ? 'text-[11px] font-semibold leading-tight tracking-[0.02em]'
      : kassaAppearanceDark && kassa15InchLayoutChrome
      ? 'text-[15px] font-semibold tracking-[0.02em]'
      : kassaAppearanceDark && kassaSxgaDenseTiles
        ? KASSA_SXGA_SIDEBAR_ZONE_LABEL
      : kassaAppearanceDark && kassaCompactChrome
      ? 'text-xs font-medium tracking-[0.02em]'
      : kassaAppearanceDark
        ? KASSA_POS_ZONE_BTN_LABEL
        : kassaLight
          ? KASSA_LIGHT_SIDEBAR_ZONE_LABEL
          : 'font-bold'

  const kassaLightCartQtyBtnShell = (compact: boolean, iconSize: 'base' | 'sm') =>
    `touch-manipulation rounded-lg flex items-center justify-center active:brightness-95 ${
      kassaLight
        ? KASSA_LIGHT_CART_QTY_BTN_FACE
        : 'bg-[#3C4D6B] text-white font-bold hover:bg-[#2D3A52]'
    } ${
      kassaWide1024Chrome
        ? 'h-7 w-7 min-h-7 min-w-7 text-sm'
        : compact
          ? iconSize === 'sm'
            ? 'h-8 w-8 text-sm'
            : 'h-8 w-8 text-base'
          : iconSize === 'sm'
            ? 'h-9 w-9 text-sm'
            : 'h-9 w-9 text-lg'
    }`

  const renderSidebarCartLine = (item: (typeof cartLinesByCategory)[number]) => {
    const choicesTotal = (item.choices || []).reduce((s, c) => s + c.price, 0)
    const lineTotal = ((item.product.price + choicesTotal) * item.quantity).toFixed(2)
    const thumbClass = kassaWide1024CartThumbClass
      ? `${kassaWide1024CartThumbClass} ${ui.cartThumbPlaceholder}`
      : kassaAppearanceDark
        ? `${KASSA_POS_CART_THUMB_SHELL} ${kassa15InchLayoutChrome ? 'h-11 w-11' : 'h-10 w-10'}`
        : `h-12 w-12 rounded-lg flex-shrink-0 ${ui.cartThumbPlaceholder}`

    return (
      <div key={item.cartKey} className={`${ui.cartRowBg} ${kassaWide15CartLineShell}`}>
        {item.product.image_url ? (
          <img
            src={item.product.image_url}
            alt={item.product.name}
            decoding="async"
            loading="eager"
            onError={kassaProductImageRetryOnError}
            className={`${thumbClass} ${
              item.product.image_display_mode === 'contain'? 'object-contain p-0.5': 'object-cover'
            }`}
          />
        ) : (
          <div className={`${thumbClass} flex items-center justify-center text-xl`}></div>
        )}
        <div className="min-w-0 flex-1">
          <p
            className={`truncate font-bold ${ui.cartTitle} ${kassaAppearanceDark ? 'text-[13px] leading-tight': 'text-sm'}`}
          >
            {item.product.name}
          </p>
          {item.choices && item.choices.length > 0 ? (
            <p className={`truncate text-xs ${ui.cartChoices}`}>{item.choices.map((c) => c.choiceName).join(', ')}</p>
          ) : null}
          {item.lineNote?.trim() ? (
            <p className={`truncate text-xs italic ${ui.cartChoices}`}>{item.lineNote.trim()}</p>
          ) : null}
          <p
            className={`font-bold ${kassaAppearanceDark ? `text-xs ${ui.priceAccentClass}`: 'text-sm text-emerald-600'}`}
          >
            €{lineTotal}
          </p>
        </div>
        <div
          className={`flex shrink-0 items-center ${kassaWide1024Chrome ? 'gap-1' : 'gap-1.5'}`}
        >
          <button
            type="button"
            onClick={() => updateQty(item.cartKey, item.quantity - 1)}
            className={
              kassaAppearanceDark
                ? `touch-manipulation ${
                    item.quantity === 1
                      ? `${kassaPosCartTrashButtonClass(cartLineQtyBtnCompact, posChrome)} ${kassaWide15CartQtyExtra} ${KASSA_BLONKYS_KEEP_CHROME_CLASS}`
                      : `${kassaPosCartQtyButtonClass(cartLineQtyBtnCompact, posChrome)} ${kassaWide15CartQtyExtra}`
                  }`
                : `${KASSA_BLONKYS_KEEP_CHROME_CLASS} touch-manipulation rounded-lg bg-red-500 text-white font-bold flex items-center justify-center hover:bg-red-600 active:brightness-95 ${
                    cartLineQtyBtnCompact ? 'h-7 w-7 text-sm': 'h-9 w-9 text-lg'
                  }`
            }
            aria-label={item.quantity === 1 ? t('kassaApp.ariaRemoveLine') : t('kassaApp.ariaDecreaseQty')}
          >
            {item.quantity === 1 ? (
              <KassaCartIconTrash
                className={
                  kassaWide1024Chrome
                    ? 'h-3.5 w-3.5'
                    : kassaAppearanceDark
                      ? 'h-[1.05rem] w-[1.05rem]'
                      : 'h-4 w-4'
                }
              />
            ) : (
              '−'
            )}
          </button>
          {!demoViewOnly && item.product.id && (
              <button
                type="button"
                onClick={() => void openEditCartItem(item)}
                className={
                  kassaAppearanceDark
                    ? `touch-manipulation ${kassaPosCartQtyButtonClass(cartLineQtyBtnCompact, posChrome)} ${kassaWide15CartQtyExtra} text-sm`
                    : kassaLightCartQtyBtnShell(cartLineQtyBtnCompact, 'sm')
                }
                title={t('kassaApp.ariaEditLine')}
                aria-label={t('kassaApp.ariaEditLine')}
              >
                <KassaCartIconPencil
                  className={kassaWide1024Chrome ? 'h-3.5 w-3.5' : 'h-4 w-4'}
                />
              </button>
            )}
          <span
            className={`text-center font-bold ${ui.numpadInput} ${
              kassaWide1024Chrome ? 'w-5 text-sm' : 'w-6 text-base'
            }`}
          >
            {item.quantity}
          </span>
          <button
            type="button"
            onClick={() => updateQty(item.cartKey, item.quantity + 1)}
            className={
              kassaAppearanceDark
                ? `touch-manipulation ${kassaPosCartQtyButtonClass(cartLineQtyBtnCompact, posChrome)} ${kassaWide15CartQtyExtra}`
                : kassaLightCartQtyBtnShell(cartLineQtyBtnCompact, 'base')
            }
            aria-label={t('kassaApp.ariaIncreaseQty')}
          >
            +
          </button>
        </div>
      </div>
    )
  }

  const renderParkedOnTableLine = (item: (typeof parkedLinesByCategory)[number]) => {
    const choicesTotal = (item.choices || []).reduce((s, c) => s + c.price, 0)
    const lineTotal = ((item.product.price + choicesTotal) * item.quantity).toFixed(2)
    return (
      <div
        key={`parked-${item.cartKey}`}
        className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${ui.cartRowBg} ${kassaWide15CartLineShell}`}
      >
        <div className="min-w-0 flex-1">
          <p className={`truncate text-sm font-semibold ${ui.cartTitle}`}>{item.product.name}</p>
          {item.choices && item.choices.length > 0 ? (
            <p className={`truncate text-xs ${ui.cartChoices}`}>{item.choices.map((c) => c.choiceName).join(', ')}</p>
          ) : null}
          {item.lineNote?.trim() ? (
            <p className={`truncate text-xs italic ${ui.cartChoices}`}>{item.lineNote.trim()}</p>
          ) : null}
          <p className={`text-xs font-bold ${ui.priceAccentClass}`}>
            {item.quantity}× · €{lineTotal}
          </p>
        </div>
        {!demoViewOnly ? (
          <div
            className={`flex shrink-0 items-center ${kassaWide1024Chrome ? 'gap-1' : 'gap-1.5'}`}
          >
            <button
              type="button"
              onClick={() => updateParkedOnTableQty(item.cartKey, item.quantity - 1)}
              className={
                kassaAppearanceDark
                  ? `touch-manipulation ${
                      item.quantity === 1
                        ? `${kassaPosCartTrashButtonClass(cartLineQtyBtnCompact, posChrome)} ${kassaWide15CartQtyExtra} ${KASSA_BLONKYS_KEEP_CHROME_CLASS}`
                        : `${kassaPosCartQtyButtonClass(cartLineQtyBtnCompact, posChrome)} ${kassaWide15CartQtyExtra}`
                    }`
                  : `${KASSA_BLONKYS_KEEP_CHROME_CLASS} touch-manipulation rounded-lg bg-red-500 text-white font-bold flex items-center justify-center hover:bg-red-600 active:brightness-95 ${
                      cartLineQtyBtnCompact ? 'h-7 w-7 text-sm' : 'h-9 w-9 text-lg'
                    }`
              }
              aria-label={item.quantity === 1 ? t('kassaApp.ariaRemoveLine') : t('kassaApp.ariaDecreaseQty')}
            >
              {item.quantity === 1 ? (
                <KassaCartIconTrash
                  className={
                    kassaWide1024Chrome
                      ? 'h-3.5 w-3.5'
                      : kassaAppearanceDark
                        ? 'h-[1.05rem] w-[1.05rem]'
                        : 'h-4 w-4'
                  }
                />
              ) : (
                '−'
              )}
            </button>
            <span
              className={`text-center font-bold ${ui.numpadInput} ${
                kassaWide1024Chrome ? 'w-5 text-sm' : 'w-6 text-base'
              }`}
            >
              {item.quantity}
            </span>
            <button
              type="button"
              onClick={() => updateParkedOnTableQty(item.cartKey, item.quantity + 1)}
              className={
                kassaAppearanceDark
                  ? `touch-manipulation ${kassaPosCartQtyButtonClass(cartLineQtyBtnCompact, posChrome)} ${kassaWide15CartQtyExtra}`
                  : kassaLightCartQtyBtnShell(cartLineQtyBtnCompact, 'base')
              }
              aria-label={t('kassaApp.ariaIncreaseQty')}
            >
              +
            </button>
          </div>
        ) : null}
      </div>
    )
  }

  const sidebarTableOrderSectionLabel =
    cart.length > 0 ? t('kassaApp.parkedOnTableSection') : t('kassaApp.floorPlanOrderHeading')

  const sidebarCartSectionLabelClass = kassaAppearanceDark
    ? 'shrink-0 text-[11px] font-bold uppercase tracking-[0.14em] text-white/90'
    : `shrink-0 text-[10px] font-bold uppercase tracking-wide ${ui.numpadMeta}`

  const sidebarCartLinesScrollClass = kassaAppearanceDark
    ? `min-h-0 flex-1 overflow-y-auto overscroll-y-contain ${
        kassa15InchLayoutChrome ? 'space-y-2.5 py-1' : 'space-y-2 py-0.5'
      }`
    : 'min-h-0 flex-1 overflow-y-auto overscroll-y-contain'

  const kassaSidebarToolsSlidePanel =
    isTheLagoonTenant(tenant) || kassa15InchLayoutChrome || kassaIpad10Chrome
  const kassaSidebarToolsOpen = isTheLagoonTenant(tenant)
    ? lagoonSidebarToolsOpen
    : kassaWide15SidebarToolsOpen
  const toggleKassaSidebarToolsOpen = () => {
    playClick()
    if (isTheLagoonTenant(tenant)) {
      setLagoonSidebarToolsOpen((open) => !open)
    } else {
      setKassaWide15SidebarToolsOpen((open) => !open)
    }
  }

  const kassaTenantDisplayName =
    tenantInfo?.business_name ||
    tenant.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')

  const kassaSxga17ViewportChrome =
    !kassaTabletViewportChrome &&
    (kassaSxgaDenseTiles || kassaCssViewportMatchesSxga17)
  /** 17″ + Mode Light — apart van Dark/speels; Light-wijzigingen hier alleen. */
  const kassaSxga17HeaderRowLight = kassaLight && kassaSxga17ViewportChrome
  /** 17″ + Mode Dark (layout speels) — niet meenemen bij Light-taken. */
  const kassaSxga17HeaderRowSpeels = kassaPosLuxury && kassaSxga17ViewportChrome
  const kassaSxga17HeaderRowLayout =
    kassaSxga17HeaderRowLight || kassaSxga17HeaderRowSpeels

  const kassaTenantNameColorClass =
    kassaPosLuxury && posChrome === 'speels'
      ? `${KASSA_SPEELS_TENANT_NAME_CLASS} hover:text-[#c4c4c4] active:text-[#989898]`
      : 'text-white hover:bg-white/15 active:bg-white/25'

  const renderKassaTenantNameButton = (
    sizeClass: string,
    maxWidthClass: string,
    truncateName = true,
  ) => (
    <button
      type="button"
      data-testid="kassa-header-tenant-name"
      onClick={() => {
        if (draftBonLineItems.length === 0 || draftBonPrinting) return
        void printDraftBonFromCart({ draftCopies: 2 })
      }}
      className={`rounded-md px-2 py-0.5 text-center font-bold leading-tight tracking-tight transition-colors ${sizeClass} ${maxWidthClass} ${kassaTenantNameColorClass} ${
        truncateName
          ? 'max-w-full truncate'
          : 'inline-flex w-auto max-w-none shrink-0 overflow-visible whitespace-nowrap [text-overflow:clip]'
      }`}
      title={kassaTenantDisplayName}
      aria-label={`${kassaTenantDisplayName} — ${t('kassaApp.cartBonTitle')}`}
    >
      {kassaTenantDisplayName}
    </button>
  )

  return (
    <div
      className={`relative flex min-h-0 flex-col overflow-hidden ${
        kassaHelpOpen
          ? 'h-full max-h-full min-h-0'
          : 'h-[100svh] max-h-[100svh] supports-[height:100dvh]:h-[100dvh] supports-[height:100dvh]:max-h-[100dvh]'
      }`}
      data-testid="kassa-app"
      data-kassa-layout={kassaLayout}
      data-kassa-vp={kassaChromeDensity}
      data-kassa-profile-id={kassaViewportProfileId}
      data-kassa-ipad={kassaIpadMenuGridCap ? '1' : '0'}
      data-kassa-lab-preview={kassaLayoutLabPreview ? '1' : '0'}
      data-kassa-sxga-header-tenant-light={kassaSxga17HeaderRowLight ? '1' : '0'}
      data-kassa-sxga-header-tenant-speels={kassaSxga17HeaderRowSpeels ? '1' : '0'}
      style={kassaRootChromeStyle}
    >
      {kassaLayoutLabPreview ? (
        <div
          className="pointer-events-none absolute bottom-1 left-1 z-[80] max-w-[min(100%,28rem)] rounded bg-black/85 px-2 py-1 font-mono text-[10px] leading-tight text-lime-300"
          data-testid="kassa-layout-lab-debug"
        >
          lab · profiel {kassaViewportProfileId} · vp {kassaChromeDensity} · mand{' '}
          {kassaActiveChromeTokens.sidebarWidthPx}px · boost {KASSA_MENU_TILE_HEIGHT_BOOST} · rij{' '}
          {kassaMenuRowPx}px
        </div>
      ) : null}
      <LogoutSoftwareConfirmModal
        open={logoutSoftwareConfirmOpen}
        kassaSpeelsChrome={kassaPosLuxury}
        onCancel={() => setLogoutSoftwareConfirmOpen(false)}
        onConfirm={() => {
          setLogoutSoftwareConfirmOpen(false)
          performLogout()
        }}
      />
      <div className={`relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden ${ui.shellBg}`}>

      {/* ── Blauwe balk: één rij — kleine tenantnaam zodat snelkoppelingen naast elkaar passen zonder horizontale scrollbar ── */}
      <div
        className={`relative z-30 flex w-full min-w-0 shrink-0 items-center ${
          kassa15InchLayoutChrome ? 'min-h-[56px] gap-1 px-1.5 py-1.5' : 'min-h-[64px] gap-1.5 px-2 py-2 sm:gap-2 sm:px-3'
        } ${
          kassaPosLuxury
            ? `${kassa15InchLayoutChrome ? 'pb-1.5' : 'pb-3'} ${kassaPlateBgClass}`
            : kassaLayout === 'speels'
              ? kassaPlateBgClass
              : 'bg-black'
        }`}
      >

        {/* Backdrop sluit menu/flyout (printer-bridge-modal heeft eigen overlay) */}
        {(hamburgerOpen || flyoutOpen) && (
          <div
            className="fixed inset-0 z-10"
            onClick={() => {
              setHamburgerOpen(false)
              setHamburgerSubOpen(null)
              setFlyoutOpen(null)
            }}
          />
        )}

        {/* ── Hamburger ── */}
        <div className="relative z-20 flex shrink-0 items-center gap-2">
          <button
            onClick={() => {
              if (hamburgerOpen) {
                setHamburgerOpen(false)
                setHamburgerSubOpen(null)
                return
              }
              if (lagoonKassaMenuPinRequiredFlag && !isSuperAdminLoggedIn()) {
                setHamburgerOpen(false)
                setHamburgerSubOpen(null)
                setHamburgerMenuPinOpen(true)
                return
              }
              setHamburgerOpen(true)
              setHamburgerSubOpen(null)
            }}
            className={`flex items-center transition-colors ${
              kassa15InchLayoutChrome
                ? 'gap-1 px-2 py-1'
                : 'gap-1.5 px-3 py-1.5 sm:gap-2 sm:px-3.5 sm:py-1.5'
            } ${
              kassaPosLuxury
                ? `${kassaSpeelsBlackGlossButtonClass(hamburgerOpen)} ${kassaSpeelsTopChromeTextClass}`
                : kassaLight
                  ? `rounded-xl ${hamburgerOpen ? KASSA_LIGHT_BTN_FACE_ON : KASSA_LIGHT_BTN_FACE}`
                : `rounded-xl ${hamburgerOpen ? KASSA_CLASSIC_BTN_FACE_ON : KASSA_CLASSIC_BTN_FACE}`
            }`}
            type="button"
            title={t('kassaApp.hamburgerMenu')}
            aria-expanded={hamburgerOpen}
          >
            <svg className="h-5 w-5 shrink-0 sm:h-6 sm:w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
            <span
              className={
                kassaSxgaDenseTiles
                  ? KASSA_SXGA_HEADER_MENU_LABEL
                  : kassaLight
                    ? 'font-bold text-sm leading-tight sm:text-[15px]'
                    : 'font-bold text-[11px] leading-tight sm:text-xs'
              }
            >
              {t('kassaApp.hamburgerMenu')}
            </span>
          </button>
          {hamburgerOpen && !hamburgerMenuPinOpen && (() => {
            const modules = filteredHamburgerModules
            const activeMod = modules.find(m => m.rowKey === hamburgerSubOpen)
            return (
              <div className="absolute top-full left-0 mt-1 flex z-30">
                {/* Eerste kolom: modules */}
                <div
                  className={`${ui.flyMenuPanel} overflow-y-auto${blonkysFlatButtons ? ` ${KASSA_BLONKYS_FLY_MENU_CLASS}` : ''}`}
                  style={{ width: 240, maxHeight: '85vh' }}
                >
                  <div
                    className={`sticky top-0 rounded-t-2xl px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white ${
                      blonkysFlatButtons
                        ? KASSA_BLONKYS_FLY_MENU_HEADER_CLASS
                        : kassaPosLuxury
                          ? kassaPlateBgClass
                          : 'bg-[#1e293b]'
                    }`}
                  >
                    {t('adminLayout.menu')}
                  </div>
                  {modules.map(mod => (
                    <div key={mod.rowKey} className={`border-b ${ui.flyMenuDivider} last:border-0`}>
                      {(
                        <button onClick={() => setHamburgerSubOpen(hamburgerSubOpen === mod.rowKey ? null : mod.rowKey)}
                          className={`w-full flex items-center justify-between px-4 py-3 transition-colors ${hamburgerSubOpen === mod.rowKey ? ui.flyMenuRowActive : ui.flyMenuRowHover}`}>
                          <span className={`font-semibold text-sm ${ui.flyMenuTextMuted}`}>
                            {mod.labelKey ? t(mod.labelKey) : mod.label}
                          </span>
                          <svg className={`w-4 h-4 ${ui.flyMenuChevron}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                        </button>
                      )}
                    </div>
                  ))}
                  <AccountMenuSessionBlock
                    tenantSlug={tenant}
                    onClose={() => {
                      setHamburgerOpen(false)
                      setHamburgerSubOpen(null)
                    }}
                  />
                </div>
                {/* Tweede popup rechts: sub-items */}
                {hamburgerOpen && hamburgerSubOpen && activeMod && (
                  <div
                    className={`ml-2 overflow-y-auto self-start ${ui.flyMenuPanel}${blonkysFlatButtons ? ` ${KASSA_BLONKYS_FLY_MENU_CLASS}` : ''}`}
                    style={{ width: 220, maxHeight: '85vh' }}
                  >
                    <div
                      className={`sticky top-0 rounded-t-2xl px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white ${
                        blonkysFlatButtons
                          ? KASSA_BLONKYS_FLY_MENU_HEADER_CLASS
                          : kassaPosLuxury
                            ? kassaPlateBgClass
                            : 'bg-[#1e293b]'
                      }`}
                    >
                      {activeMod.labelKey ? t(activeMod.labelKey) : activeMod.label}
                    </div>
                    {activeMod.items.map(item => (
                      <Link key={item.id} href={item.href} prefetch={item.href === baseUrl ? false : undefined} onClick={() => {
                        setHamburgerOpen(false)
                        setHamburgerSubOpen(null)
                      }}
                        className={`flex items-center px-4 py-3 ${ui.flyMenuRowHover} border-b ${ui.flyMenuDivider} text-sm ${ui.flyMenuTextMuted} transition-colors`}>
                        <span>{item.labelKey ? t(item.labelKey) : item.label}</span>
                      </Link>
                    ))}
                    {activeMod.rowKey === 'account' && (
                      <AccountMenuSessionBlock
                        tenantSlug={tenant}
                        onClose={() => { setHamburgerOpen(false); setHamburgerSubOpen(null) }}
                      />
                    )}
                  </div>
                )}
              </div>
            )
          })()}
        </div>

        {kassaPosLuxury && !kassaTabletViewportChrome && !kassaSxga17HeaderRowSpeels ? (
          <div
            className={`pointer-events-none absolute inset-y-0 left-0 right-0 z-[15] flex items-center justify-center overflow-visible ${KASSA_LUXURY_HEADER_TENANT_OVERLAY_PADDING_DEFAULT}`}
            aria-hidden={false}
          >
            <div
              className={`pointer-events-auto flex w-full justify-center overflow-visible ${
                kassaWide1024Chrome ? 'translate-x-[4cm]' : ''
              }`}
            >
              {renderKassaTenantNameButton(
                kassa15InchLayoutChrome
                  ? 'text-base sm:text-lg'
                  : 'text-lg sm:text-xl md:text-2xl lg:text-3xl min-[1800px]:!text-xl min-[1800px]:translate-x-6',
                kassa15InchLayoutChrome
                  ? 'max-w-[min(100%,16rem)]'
                  : 'max-w-[min(100%,26rem)] sm:max-w-[min(100%,30rem)] md:max-w-[min(100%,36rem)]',
                true,
              )}
            </div>
          </div>
        ) : null}

        {kassaPosLuxury && kassaTabletHeaderTenantCentered ? (
          <div
            className="pointer-events-none absolute inset-y-0 left-0 right-0 z-[24] flex items-center justify-center"
            aria-hidden={false}
          >
            <div
              data-testid="kassa-tablet-header-tenant-name"
              className={`pointer-events-auto flex min-w-0 items-center justify-center px-1.5 ${
                kassaIpad129Chrome
                  ? 'max-w-[13rem] sm:max-w-[15rem]'
                  : 'max-w-[11rem] sm:max-w-[12rem]'
              }`}
            >
              {renderKassaTenantNameButton('text-base sm:text-lg', 'w-full')}
            </div>
          </div>
        ) : null}

        <div className="relative z-20 flex min-w-0 flex-1 items-center gap-1 sm:gap-1.5">
        {!kassaPosLuxury && !kassaSxga17HeaderRowLight ? (
        <div
          className={`flex min-w-0 shrink-0 flex-col justify-center px-0.5 ${
            kassa15InchLayoutChrome
              ? 'ml-1 max-w-[5.25rem]'
              : kassaCompactChrome
              ? 'ml-2 max-w-[6.5rem]'
              : 'ml-[1cm] max-w-[9rem] sm:max-w-[11rem] md:max-w-[14rem] lg:max-w-[16rem]'
          }`}
        >
          {renderKassaTenantNameButton(
            'text-base sm:text-lg md:text-xl',
            'w-full',
          )}
        </div>
        ) : null}

        <div
          className={`relative flex min-h-0 min-w-0 items-center ${
            kassaSxga17HeaderRowLayout
              ? 'ml-1 shrink-0'
              : 'min-w-0 flex-1'
          } ${
            kassaSxga17HeaderRowLayout
              ? ''
              : kassa15InchLayoutChrome || kassaTabletViewportChrome
                ? 'ml-1.5'
                : kassaCompactChrome
                  ? 'ml-[2cm]'
                  : 'ml-[4cm]'
          }`}
        >
          <nav
            aria-label={t('kassaApp.quickLinksAria')}
            className={`flex min-h-0 min-w-0 items-center justify-start overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
              kassaSxga17HeaderRowLayout
                ? 'max-w-none shrink-0 flex-nowrap gap-1'
                : kassa15InchLayoutChrome
                  ? 'min-w-0 flex-1 flex-nowrap gap-1'
                  : 'min-w-0 flex-1 flex-nowrap gap-1.5 sm:gap-2'
            }`}
          >

          {kassaReservationsNavEnabled && !kassaIpad10Chrome && (
            <button
              type="button"
              onClick={() => {
                acknowledgeOnlineReservationsNav()
                setShowReservations(true)
              }}
              title={t('kassaApp.navReservations')}
              className={`relative ${
                onlineReservNavBlink
                  ? `${kassaDarkHeaderBtnShell} animate-pulse bg-red-600 text-white shadow-lg ring-2 ring-red-400/80 hover:bg-red-700 active:bg-red-800`
                  : headerQuickLinkBtnClass
              }`}
            >
              <span className={kassaHeaderQuickLinkLabelClass}>{t('kassaApp.navReservations')}</span>
              {(pendingReservCount > 0 || onlineReservNavBlink) && (
                <span className="absolute -right-1 -top-1.5 flex h-7 min-w-[26px] items-center justify-center rounded-full border-2 border-white bg-red-600 px-1.5 text-sm font-black text-white shadow-lg sm:-right-2 sm:-top-2">
                  {pendingReservCount > 0 ? pendingReservCount : '!'}
                </span>
              )}
            </button>
          )}

          {!demoViewOnly && (
            <button
              type="button"
              onClick={openKlantschermWindow}
              title={t('kassaApp.customerDisplayHint')}
              aria-hidden={KASSA_HEADER_HIDE_CUSTOMER_DISPLAY_AND_SOUND}
              tabIndex={KASSA_HEADER_HIDE_CUSTOMER_DISPLAY_AND_SOUND ? -1 : 0}
              className={`relative ${headerQuickLinkBtnClass} ${
                KASSA_HEADER_HIDE_CUSTOMER_DISPLAY_AND_SOUND ? 'hidden': ''
              }`}
            >
              <span className={kassaHeaderQuickLinkLabelClass}>{t('kassaApp.openCustomerDisplay')}</span>
            </button>
          )}

          {isAdminSubmenuEnabled('sm_orders_display', tenant, effectiveAccess, effectiveJson) &&
            !kassaIpad10Chrome && (
            <Link
              href={shopDisplayNavHref}
              title={t('kassaApp.navShopDisplay')}
              className={headerQuickLinkBtnClass}
            >
              <span className={kassaHeaderQuickLinkLabelClass}>{t('kassaApp.navShopDisplay')}</span>
            </Link>
          )}

          {isAdminSubmenuEnabled('sm_orders_keuken', tenant, effectiveAccess, effectiveJson) && (
            <Link
              href={keukenNavHref}
              title={t('kassaApp.navKitchenDisplay')}
              className={headerQuickLinkBtnClass}
            >
              <span className={kassaHeaderQuickLinkLabelClass}>{t('kassaApp.navKitchenDisplay')}</span>
            </Link>
          )}

          {KASSA_UI_APPEARANCE_TOGGLE_ENABLED ? (
            <KassaModePicker
              layout={kassaLayout}
              onSelect={setKassaLayout}
              t={t}
              triggerClassName={`${headerQuickLinkBtnClass} gap-0.5 sm:gap-1`}
              labelClassName={kassaHeaderQuickLinkLabelClass}
              panelClassName={`overflow-hidden rounded-xl border shadow-xl ${ui.flyMenuBorder} ${kassaPosLuxury ? kassaPlateBgClass : kassaAppearanceDark ? 'bg-[#151a21]' : 'bg-white'}`}
              rowHoverClassName={ui.langRowHover}
              rowActiveClassName={ui.langRowActive}
              rowInactiveClassName={ui.langRowInactive}
            />
          ) : null}

          {isOntbijthuisjeHotmixTenant(tenant) ? (
            <a
              href={ONTBIJTHUISJE_HOTMIX_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="kassa-hotmix-link"
              title="Hotmix Radio"
              className={`${headerQuickLinkBtnClass} gap-0.5 sm:gap-1`}
            >
              <span className={kassaHeaderQuickLinkLabelClass}>Hotmix Radio</span>
            </a>
          ) : null}

          <button
            type="button"
            onClick={() => openKassaHelp()}
            className={
              kassaPosLuxury
                ? `${kassaHeaderQuickLinkShell} ${kassaPosButtonClass(kassaHelpOpen, posChrome)} ${kassaSpeelsTopChromeTextClass}`
                : `${kassaHeaderQuickLinkShell} rounded-xl font-bold ${
                    kassaHelpOpen
                      ? kassaLight
                        ? KASSA_LIGHT_BTN_FACE_ON
                        : KASSA_CLASSIC_BTN_FACE_ON
                      : kassaLight
                        ? KASSA_LIGHT_BTN_FACE
                        : KASSA_CLASSIC_BTN_FACE
                  }`
            }
            title={t('kassaApp.helpVideoButton')}
          >
            <span className={kassaHeaderQuickLinkLabelClass}>{t('kassaApp.helpVideoButton')}</span>
          </button>

          <button
            type="button"
            onClick={toggleSound}
            aria-hidden={KASSA_HEADER_HIDE_CUSTOMER_DISPLAY_AND_SOUND}
            tabIndex={KASSA_HEADER_HIDE_CUSTOMER_DISPLAY_AND_SOUND ? -1 : 0}
            className={`${headerQuickLinkBtnClass} ${
              soundsOn || kassaAppearanceDark ? '' : 'bg-white/10 text-white hover:bg-white/20'
            } ${KASSA_HEADER_HIDE_CUSTOMER_DISPLAY_AND_SOUND ? 'hidden': ''}`}
            title={soundsOn ? t('kassaApp.soundOnTitle') : t('kassaApp.soundOffTitle')}
          >
            <span className={kassaHeaderQuickLinkLabelClass}>
              {soundsOn ? t('kassaApp.soundOnTitle') : t('kassaApp.soundOffTitle')}
            </span>
          </button>

          {isKassaAzertyOskManualOpenEnabled(tenant) &&
          (kassaSxga17HeaderRowLight || kassaSxga17HeaderRowSpeels || !kassaPosLuxury) ? (
            <KassaAzertyOskHeaderToggle
              className={kassaHeaderQuickLinkShell}
              labelClassName={kassaHeaderQuickLinkLabelClass}
              resolveFaceClass={kassaAzertyOskHeaderFaceClass}
            />
          ) : null}

          {activeKassaStaff && !demoViewOnly && (
            <div className="flex max-w-[7rem] shrink-0 items-center rounded-md bg-emerald-600/90 px-1.5 py-1 text-[10px] font-bold text-white md:max-w-[10rem] md:text-xs">
              <span className="truncate" title={activeKassaStaff.name}>
                {activeKassaStaff.name}
              </span>
            </div>
          )}
          </nav>
        </div>

        {kassaSxga17HeaderRowLayout ? (
          <div
            data-testid="kassa-header-tenant-inline"
            className="relative z-20 flex min-w-0 flex-1 items-center justify-start overflow-visible px-1.5 sm:px-2"
          >
            {renderKassaTenantNameButton(
              KASSA_SXGA_LUXURY_HEADER_TENANT_NAME_SIZE_CLASS,
              KASSA_SXGA_LUXURY_HEADER_TENANT_NAME_MAX_WIDTH_CLASS,
              false,
            )}
          </div>
        ) : null}

        <div
          className={`relative z-20 flex shrink-0 items-center gap-1 sm:gap-1.5 ${
            kassaPosLuxury ? 'ml-auto' : ''
          }`}
        >
          {isTheLagoonTenant(tenant) ? (
            <button
              type="button"
              onClick={clearCart}
              disabled={billLines.length === 0}
              title={t('kassaApp.remove')}
              aria-label={t('kassaApp.remove')}
              className={
                posChrome === 'speels'
                  ? `${kassaDarkHeaderBtnShell} min-w-[5.25rem] px-4 sm:min-w-[5.75rem] sm:px-5 ${KASSA_HEADER_QUICK_LINK_LABEL} ${kassaSpeelsRedGlossButtonClass(false)} disabled:pointer-events-none disabled:opacity-45`
                  : `${kassaDarkHeaderBtnShell} min-w-[5rem] px-4 ${KASSA_HEADER_QUICK_LINK_LABEL} ${kassaPosRemoveButtonClass(posChrome)} disabled:pointer-events-none disabled:opacity-45`
              }
            >
              <span className="truncate">{t('kassaApp.remove')}</span>
            </button>
          ) : null}

          {isKassaAzertyOskManualOpenEnabled(tenant) &&
          kassaPosLuxury &&
          !kassaSxga17HeaderRowSpeels ? (
            <KassaAzertyOskHeaderToggle
              className={kassaHeaderQuickLinkShell}
              labelClassName={kassaHeaderQuickLinkLabelClass}
              resolveFaceClass={kassaAzertyOskHeaderFaceClass}
            />
          ) : null}

        <button
          type="button"
          onClick={() => setLogoutSoftwareConfirmOpen(true)}
          title={t('kassaApp.logout')}
          className={
            kassaPosLuxury
              ? `relative z-20 ${KASSA_BLONKYS_KEEP_CHROME_CLASS} ${kassa15InchLayoutChrome ? kassaHeaderQuickLinkShell : kassaDarkHeaderBtnShell} ${
                  posChrome === 'speels'
                    ? kassaSpeelsRedGlossButtonClass(false)
                    : `${kassaSpeelsBlackGlossButtonClass(true)} ${kassaSpeelsTopChromeTextClass}`
                }`
              : `relative z-20 ${KASSA_BLONKYS_KEEP_CHROME_CLASS} inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-lg px-1.5 py-1 font-bold transition-colors sm:gap-1 sm:px-2.5 sm:py-1.5 ${
                  kassaLight
                    ? `text-sm sm:text-[15px] ${KASSA_LIGHT_BTN_FACE}`
                    : `text-[11px] sm:text-sm ${KASSA_CLASSIC_BTN_FACE}`
                }`
          }
        >
          <span className={kassaHeaderQuickLinkLabelClass}>{t('kassaApp.logout')}</span>
        </button>
        </div>
        </div>

      </div>

      {/* ── Offline / PWA banner ── */}
      {isOnline === false && (
        <div className="flex-shrink-0 bg-red-700 text-white text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 py-1.5 px-4 text-center">
          <span className="font-bold">{t('kassaApp.offlineModeActive')}</span>
          <span className="opacity-95 font-normal">{t('kassaApp.offlineBanner')}</span>
        </div>
      )}
      {installPrompt && !isInstalled && (
        <div className="flex-shrink-0 bg-[#3C4D6B] text-white text-xs font-semibold flex items-center justify-between gap-2 py-1.5 px-4">
          <span> {t('kassaApp.pwaInstallBanner')}</span>
          <div className="flex gap-2">
            <button onClick={handleInstallPWA} className={ui.pwaInstallBtn}>{t('kassaApp.install')}</button>
            <button onClick={() => setInstallPrompt(null)} className="text-white/70 hover:text-white text-lg leading-none">×</button>
          </div>
        </div>
      )}

      {/* ── Body: midden + rechts ── */}
      <div
        className={`flex min-h-0 flex-1 w-full ${
          kassaSidebarToolsSlidePanel && selectedCategory
            ? 'overflow-x-visible overflow-y-hidden'
            : 'overflow-hidden'
        }`}
      >

        {/* ── Midden: categorieën / producten ── */}
        <div
          className={`relative flex min-h-0 flex-1 flex-col ${
            kassaSidebarToolsSlidePanel
              ? 'overflow-x-visible overflow-y-hidden'
              : 'overflow-hidden'
          } ${kassaPlateBgClass}`}
        >

          {/* Categoriebalk boven producten: alle tenant-categorieën, horizontaal scrollbaar */}
          {selectedCategory && categories.length > 0 && (
            <div
              ref={kassaCategoryStripBarRef}
              data-testid="kassa-category-strip-bar"
              className={`flex shrink-0 items-stretch border-b ${ui.categoryStripBorder} ${ui.categoryStripBg} ${
                kassaAppearanceDark ? 'pl-2': ''
              } ${
                kassaSidebarToolsSlidePanel
                  ? 'relative z-[25] -mr-14 w-[calc(100%+3.5rem)] max-w-none'
                  : ''
              }`}
            >
              <button
                type="button"
                onClick={handleCategoryClear}
                title={t('kassaApp.backToCategories')}
                aria-label={t('kassaApp.backToCategories')}
                className={`touch-manipulation select-none flex shrink-0 items-center justify-center min-h-[3rem] min-w-[3.75rem] px-3 pl-4 transition-colors active:brightness-95 sm:min-h-[3.25rem] sm:min-w-[4.25rem] sm:pl-5 ${ui.categoryStripHover} border-r ${ui.categoryStripBorder}`}
              >
                <svg
                  className={`h-7 w-7 shrink-0 sm:h-8 sm:w-8 ${kassaAppearanceDark ? 'text-[#f0f0f0]': ui.categoryStripIcon}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <div
                ref={kassaCategoryStripRef}
                data-testid="kassa-category-strip"
                role="tablist"
                aria-label={t('kassaApp.categories')}
                onPointerDown={handleCategoryStripPointerDown}
                onPointerUp={handleCategoryStripPointerUp}
                onPointerCancel={handleCategoryStripPointerCancel}
                onClick={handleCategoryStripClick}
                className={`flex min-w-0 flex-1 touch-pan-x overflow-x-auto overflow-y-hidden overscroll-x-contain select-none [scrollbar-gutter:stable] [-webkit-overflow-scrolling:touch] ${
                  kassaCompactChrome ? 'gap-2 px-2 py-2': 'gap-1.5 px-1.5 py-1.5'
                } ${kassaSidebarToolsSlidePanel ? 'pr-16' : ''}`}
              >
                {categories.map((cat) => {
                  const active =
                    cat.id !== undefined &&
                    cat.id !== null &&
                    selectedCategory.id !== undefined &&
                    selectedCategory.id !== null &&
                    String(cat.id) === String(selectedCategory.id)
                  return (
                    <button
                      key={cat.id ?? cat.name}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-kassa-strip-category-id={cat.id != null ? String(cat.id) : undefined}
                      className={`shrink-0 touch-pan-x whitespace-nowrap leading-tight ${
                        kassaCompactChrome
                          ? 'px-3 py-1.5 text-sm'
                          : 'px-2.5 py-1 text-xs sm:px-3 sm:py-1.5 sm:text-sm'
                      } ${
                        kassaPosLuxury
                          ? posChrome === 'speels'
                            ? blonkysFlatButtons
                              ? blonkysSpeelsCategoryStripButtonClass(active)
                              : kassaSpeelsCategoryStripButtonClass(active)
                            : kassaPosButtonClass(active, posChrome)
                          : kassaClassicDark
                            ? `rounded-lg border-transparent ${active ? KASSA_CLASSIC_BTN_FACE_ON : KASSA_CLASSIC_BTN_FACE}`
                          : active
                            ? `rounded-lg border-transparent ${KASSA_LIGHT_BTN_FACE_ON}`
                            : `rounded-lg ${KASSA_LIGHT_MENU_TILE_BORDER_CLASS} ${KASSA_LIGHT_MENU_TILE_BORDER} bg-white ${ui.categoryStripText} ${ui.categoryStripHover}`
                      }`}
                    >
                      {cat.icon ? <span className="mr-0.5 text-sm sm:text-base">{cat.icon}</span> : null}
                      {cat.name}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <div className={`flex min-h-0 flex-1 flex-col ${kassaAppearanceDark ? 'px-3 pb-3 pt-1.5': ''}`}>
            <div
              className={`flex min-h-0 flex-1 flex-col overflow-hidden ${
                kassaRecessTrayClass ? `${kassaRecessTrayClass} ${KASSA_POS_BTN_SHAPE}`: ''
              }`}
            >
          {/* Grid — min-h-0 nodig: anders groeit de flex-child mee met alle tegels en wordt onderaan afgekapt zonder scroll */}
          <div
            ref={kassaMenuScrollRef}
            data-testid="kassa-menu-scroll"
            className={`relative flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain p-4 touch-manipulation [overflow-anchor:none] [scrollbar-gutter:stable] ${kassaLayoutMenuScrollFlatBgClass(kassaLayout)}`}
          >
            {menuLoading ? (
              <div data-testid="kassa-menu-loading" className={`flex items-center justify-center min-h-[12rem] text-lg ${ui.menuEmptyMuted}`}>{t('kassaApp.loading')}</div>
            ) : !selectedCategory ? (
              /* Categorieën: responsief raster; rijhoogte vult viewport; gap-4 = KASSA_MENU_GRID_GAP_PX */
              categories.length === 0 ? (
                <div className={`flex flex-col items-center justify-center min-h-[12rem] ${ui.menuEmptyMuted}`}>
                  <span className="text-5xl mb-3"></span>
                  <p className="font-semibold">{t('kassaApp.noCategoriesTitle')}</p>
                  <p className="text-sm mt-1">{t('kassaApp.noCategoriesHint')}</p>
                </div>
              ) : (
                <div
                  ref={kassaCategoryGridRef}
                  data-testid="kassa-category-grid"
                  data-kassa-sxga-tiles={kassaSxgaDenseTiles ? '1': '0'}
                  data-kassa-ipad-menu-grid-cap={kassaIpadMenuGridCap ? '1' : '0'}
                  onPointerDown={handleCategoryGridPointerDown}
                  onPointerUp={handleCategoryGridPointerUp}
                  onPointerCancel={handleCategoryGridPointerCancel}
                  onClick={handleCategoryGridClick}
                  className={`grid min-h-0 w-full grid-cols-2 pb-1 touch-manipulation select-none ${
                    kassaSxgaDenseTiles
                      ? 'gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5'
                      : kassa15InchLayoutChrome
                        ? 'gap-2 grid-cols-4'
                        : kassaDefaultMenuGridColsClass
                  } [&>*]:min-h-0 ${kassaSxgaDenseTiles ? 'items-start': 'items-stretch'}`}
                  style={
                    kassaSxgaDenseTiles
                      ? { gridAutoRows: 'max-content' }
                      : kassa15InchLayoutChrome
                        ? {
                            gridAutoRows: `${kassaMenuRowPx}px`,
                            gridTemplateColumns: `repeat(${kassaMenuClassicGridCols}, minmax(0, 1fr))`,
                          }
                    : { gridAutoRows: `${kassaMenuRowPx}px`}
                  }
                >
                  {categories.map((cat, catIndex) => {
                    const tile = cat.id ? categoryTileImageByCategoryId.get(cat.id) : undefined
                    return (
                      <KassaCategoryTileButton
                        key={cat.id}
                        category={cat}
                        imageUrl={tile?.url}
                        tileIndex={catIndex}
                        classicGridCols={kassaMenuClassicGridCols}
                        sxgaDenseTileLayout={kassaSxgaDenseTiles}
                        posLuxuryAppearance={kassaPosLuxury}
                        classicDarkAppearance={kassaClassicDark}
                        speelsAppearance={kassaLayout === 'speels'}
                        classicFlatChrome={ohGreenClassicFlatTiles}
                      />
                    )
                  })}
                </div>
              )
            ) : (
              /* Producten: zelfde raster als categorieën */
              productsInSelectedCategory.length === 0 ? (
                  <div className={`flex flex-col items-center justify-center min-h-[12rem] ${ui.menuEmptyMuted}`}>
                    <span className="text-5xl mb-3"></span>
                    <p className="font-semibold">{t('kassaApp.noProductsInCategory')}</p>
                  </div>
                ) : (
                  <div
                    ref={kassaProductGridRef}
                    data-testid="kassa-product-grid"
                    data-kassa-sxga-tiles={kassaSxgaDenseTiles ? '1': '0'}
                    data-kassa-ipad-menu-grid-cap={kassaIpadMenuGridCap ? '1' : '0'}
                    onPointerDown={handleProductGridPointerDown}
                    onPointerUp={handleProductGridPointerUp}
                    onPointerCancel={handleProductGridPointerCancel}
                    onClick={handleProductGridClick}
                    className={`grid min-h-0 w-full grid-cols-2 pb-1 touch-manipulation select-none ${
                      kassaSxgaDenseTiles
                        ? 'gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5'
                        : kassa15InchLayoutChrome
                          ? 'gap-2 grid-cols-4'
                          : kassaDefaultMenuGridColsClass
                    } [&>*]:min-h-0 ${kassaSxgaDenseTiles ? 'items-start': 'items-stretch'}`}
                    style={
                      kassaSxgaDenseTiles
                        ? { gridAutoRows: 'max-content' }
                        : kassa15InchLayoutChrome
                          ? {
                              gridAutoRows: `${kassaMenuRowPx}px`,
                              gridTemplateColumns: `repeat(${kassaMenuClassicGridCols}, minmax(0, 1fr))`,
                            }
                      : { gridAutoRows: `${kassaMenuRowPx}px`}
                    }
                  >
                    {productsInSelectedCategory.map((product, productIndex) => {
                      const inCart = product.id
                        ? (cartQtyByProductId.get(String(product.id)) ?? 0)
                        : 0
                      const hasOpts = product.id ? productIdsWithOptionsSet.has(product.id) : false
                      return (
                        <KassaProductTileButton
                          key={product.id}
                          product={product}
                          inCart={inCart}
                          hasOpts={hasOpts}
                          tileIndex={productIndex}
                          classicGridCols={kassaMenuClassicGridCols}
                          sxgaDenseTileLayout={kassaSxgaDenseTiles}
                          posLuxuryAppearance={kassaPosLuxury}
                          classicDarkAppearance={kassaClassicDark}
                          speelsAppearance={kassaLayout === 'speels'}
                          classicFlatChrome={ohGreenClassicFlatTiles}
                        />
                      )
                    })}
                  </div>
                )
            )}
          </div>
          {kassaQuickMenuVisible ? (
          <div
            data-testid="kassa-quick-menu-panel"
            className={`shrink-0 border-t px-2 py-1.5 ${
              kassaPosLuxury
                ? `${KASSA_POS_RULE_BLACK} ${kassaPlateBgClass}`
                : kassaClassicDark
                  ? 'border-zinc-600'
                  : 'border-gray-300'
            }`}
          >
            <div className="grid w-full gap-1 sm:gap-1.5 [grid-template-columns:repeat(auto-fit,minmax(min(100%,9.25rem),1fr))]">
              {kassaQuickMenuActions.map((action) => {
                const enabled = isKassaQuickMenuActionEnabled(action)
                if (!enabled) return null
                const label = t(action.labelKey)
                if (action.kind === 'clock') {
                  return (
                    <button
                      key={action.key}
                      type="button"
                      disabled={!enabled}
                      aria-disabled={!enabled}
                      className={kassaQuickMenuPanelBtnClass(enabled)}
                      onClick={() => {
                        if (!enabled) return
                        openStaffClockModal(action.clockAction)
                      }}
                    >
                      {label}
                    </button>
                  )
                }
                if (action.kind === 'onAccount') {
                  return (
                    <button
                      key={action.key}
                      type="button"
                      className={kassaQuickMenuPanelBtnClass(true)}
                      onPointerDown={() => prefetchKassaNameTabs(tenant)}
                      onClick={() => {
                        playClick()
                        setShowNameAccountModal(true)
                      }}
                    >
                      {label}
                    </button>
                  )
                }
                if (action.kind === 'drawer') {
                  return (
                    <button
                      key={action.key}
                      type="button"
                      data-testid="kassa-quick-menu-open-drawer"
                      className={kassaQuickMenuPanelBtnClass(true)}
                      onClick={() => {
                        playClick()
                        void openCashDrawer(printAgentSendContext)
                      }}
                    >
                      {label}
                    </button>
                  )
                }
                if (!action.href) return null
                return (
                  <Link
                    key={action.key}
                    href={action.href}
                    prefetch={false}
                    className={kassaQuickMenuPanelBtnClass(true)}
                    onClick={() => {
                      playClick()
                    }}
                  >
                    {label}
                  </Link>
                )
              })}
            </div>
          </div>
          ) : null}
            </div>
          </div>
        </div>

        {/* ── Rechts: numpad / cart ── */}
        <div
          data-kassa-sidebar="1"
          className={`${
            kassaCompactChrome || kassaIpadTabletChrome
              ? `w-[var(--kassa-sidebar-width)] ${kassaIpadTabletChrome ? 'max-w-[42vw]' : 'max-w-[46vw]'}`
              : 'w-80 sm:w-96 lg:w-[var(--kassa-sidebar-width)]'
          } ${
            kassa15InchLayoutChrome ? 'max-w-[46vw]' : ''
          } relative flex min-h-0 min-w-0 flex-shrink-0 flex-col overflow-y-hidden ${
            kassaSxgaDenseTiles ? 'overflow-x-visible': 'overflow-hidden'
          } ${
            kassaPosLuxury
              ? `border-l ${KASSA_POS_RULE_BLACK} ${kassaPlateBgClass}`
              : ui.sidebarBg
          }`}
        >

        {kassaSidebarToolsSlidePanel ? (
          <button
            type="button"
            data-testid="kassa-sidebar-tools-toggle"
            aria-expanded={kassaSidebarToolsOpen}
            aria-controls="kassa-sidebar-tools-panel"
            title={kassaSidebarToolsOpen ? 'Knoppen sluiten' : 'Knoppen openen'}
            aria-label={kassaSidebarToolsOpen ? 'Knoppen sluiten' : 'Knoppen openen'}
            onClick={toggleKassaSidebarToolsOpen}
            className="absolute left-0 top-0 z-20 flex h-10 w-14 items-center justify-center rounded-br-xl border border-l-0 border-t-0 border-black/70 bg-[#1a1a1a] text-[#ececec] shadow-[0_4px_10px_rgba(0,0,0,0.55)]"
          >
            <svg
              viewBox="0 0 24 24"
              className={`h-6 w-6 transition-transform duration-300 ${kassaSidebarToolsOpen ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              strokeWidth={2.6}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M5 7l7 6 7-6" />
              <path d="M5 14l7 6 7-6" />
            </svg>
          </button>
        ) : null}

        <div
          id="kassa-sidebar-tools-panel"
          className={
            kassaSidebarToolsSlidePanel
              ? `absolute inset-x-0 top-0 z-20 transition-transform duration-300 ease-out ${kassaPlateBgClass} ${
                  kassaSidebarToolsOpen
                    ? 'translate-y-0 shadow-[0_14px_28px_rgba(0,0,0,0.5)]'
                    : 'pointer-events-none -translate-y-full'
                }`
              : 'contents'
          }
        >
        {kassaSidebarToolsSlidePanel ? (
          <div className="h-10 w-full shrink-0" aria-hidden data-testid="kassa-sidebar-tools-chevron-strip" />
        ) : null}
        {/* Zone: Verkoop / Binnen / Terras */}
        <div
          className={`shrink-0 ${
            kassa15InchLayoutChrome
              ? 'px-2 pt-2 pb-0.5'
              : kassaAppearanceDark
                ? 'px-2.5 pt-3 pb-1 sm:px-3'
                : 'px-2 pt-1.5 pb-1'
          }`}
        >
            <div className={`flex min-w-0 ${kassaSidebarRowGapClass}`}>
              <button
                type="button"
                aria-pressed={kassaZoneTab === 'sales'}
                title={showKassaStaffClockButton ? t('staffClock.salesPickTitle') : undefined}
                onClick={() => {
                  setShowTablePicker(false)
                  if (showKassaStaffClockButton) {
                    setKassaZoneTab('sales')
                    openStaffSalesPickModal()
                  } else {
                    playClick()
                    setKassaZoneTab(null)
                  }
                }}
                className={`flex min-w-0 flex-1 items-center justify-center px-2 transition-colors sm:px-3 ${kassaSidebarFloorZoneTouchClass} ${
                  kassaLayout === 'speels'
                    ? `font-semibold ${kassaSpeelsOrderTypeButtonClass(kassaZoneTab === 'sales')}`
                    : kassaLight
                      ? `rounded-xl font-bold ${kassaZoneTab === 'sales' ? KASSA_LIGHT_BTN_FACE_ON : KASSA_LIGHT_BTN_FACE}`
                    : `rounded-xl font-bold ${kassaZoneTab === 'sales' ? KASSA_CLASSIC_ACTION_BTN_FACE_ON : KASSA_CLASSIC_ACTION_BTN_FACE}`
                }`}
                data-testid="kassa-zone-sales"
              >
                <span className={`${kassaSidebarZoneLabelClass} whitespace-nowrap`}>
                  {t('kassaApp.floorZoneSales')}
                </span>
              </button>
              <button
                type="button"
                aria-pressed={kassaZoneTab === 'inside'}
                onClick={() => {
                  playClick()
                  if (kassaZoneTab === 'inside' && showTablePicker) {
                    setShowTablePicker(false)
                    setKassaZoneTab(null)
                    return
                  }
                  setPickerBrowseZone(FLOOR_PLAN_ZONE_INSIDE)
                  setKassaZoneTab('inside')
                  setShowTablePicker(true)
                }}
                className={`flex min-w-0 flex-1 flex-col items-center justify-center px-2 transition-colors sm:px-3 ${kassaSidebarFloorZoneTouchClass} ${
                  kassaLayout === 'speels'
                    ? `font-semibold ${kassaSpeelsOrderTypeButtonClass(kassaZoneTab === 'inside')}`
                    : kassaLight
                      ? `rounded-xl font-bold ${kassaZoneTab === 'inside' ? KASSA_LIGHT_BTN_FACE_ON : KASSA_LIGHT_BTN_FACE}`
                    : `rounded-xl font-bold ${kassaZoneTab === 'inside' ? KASSA_CLASSIC_ACTION_BTN_FACE_ON : KASSA_CLASSIC_ACTION_BTN_FACE}`
                }`}
              >
                <span className={kassaSidebarZoneLabelClass}>{t('kassaApp.floorZoneInside')}</span>
                {orderType === 'DINE_IN' && tableNumber && dineInFloorZone === FLOOR_PLAN_ZONE_INSIDE ? (
                  <span className="mt-0.5 text-xs font-semibold opacity-95">
                    {kassaStoolsByZone[FLOOR_PLAN_ZONE_INSIDE].some((s) => s.stoolNumber === tableNumber)
                      ? ` ${tableNumber}`
                      : ` ${tableNumber}`}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                aria-pressed={kassaZoneTab === 'terrace'}
                onClick={() => {
                  playClick()
                  if (kassaZoneTab === 'terrace' && showTablePicker) {
                    setShowTablePicker(false)
                    setKassaZoneTab(null)
                    return
                  }
                  setPickerBrowseZone(FLOOR_PLAN_ZONE_TERRACE)
                  setKassaZoneTab('terrace')
                  setShowTablePicker(true)
                }}
                className={`flex min-w-0 flex-1 flex-col items-center justify-center px-2 transition-colors sm:px-3 ${kassaSidebarFloorZoneTouchClass} ${
                  kassaLayout === 'speels'
                    ? `font-semibold ${kassaSpeelsOrderTypeButtonClass(kassaZoneTab === 'terrace')}`
                    : `rounded-xl font-bold ${kassaZoneTab === 'terrace' ? KASSA_TERRACE_BTN_FACE_ON : KASSA_TERRACE_BTN_FACE}`
                }`}
              >
                <span className={kassaSidebarZoneLabelClass}>{t('kassaApp.floorZoneTerrace')}</span>
                {orderType === 'DINE_IN' && tableNumber && dineInFloorZone === FLOOR_PLAN_ZONE_TERRACE ? (
                  <span className="mt-0.5 text-xs font-semibold opacity-95">
                    {kassaStoolsByZone[FLOOR_PLAN_ZONE_TERRACE].some((s) => s.stoolNumber === tableNumber)
                      ? ` ${tableNumber}`
                      : ` ${tableNumber}`}
                  </span>
                ) : null}
              </button>
            </div>
        </div>

        {/* Besteltype: drie losse knoppen (ter plaatse / afhalen / leveren) */}
        <div
          className={`shrink-0 ${
            kassaAppearanceDark
              ? kassa15InchLayoutChrome
                ? 'mx-2 mb-2 mt-1.5 space-y-1.5'
                : kassaCompactChrome
                ? 'mx-2.5 mb-3 mt-2.5 space-y-2'
                : 'mx-3 mb-3 mt-3 space-y-3'
              : 'mx-2 mt-2.5 mb-2'
          }`}
          data-testid="kassa-order-type-bar"
        >
          <div className={`flex ${kassaSidebarRowGapClass}`}>
            <button
              type="button"
              aria-pressed={orderType === 'DINE_IN'}
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return
                selectOrderType('DINE_IN')
              }}
              onClick={() => selectOrderType('DINE_IN')}
              className={kassaPosOrderTypeButtonClass(orderType === 'DINE_IN')}
            >
              <span className={kassaSidebarActionLabelClass}>{t('kassaApp.orderTypeDineIn')}</span>
              {orderType === 'DINE_IN' && tableNumber ? (
                <span className="mt-0.5 max-w-full truncate text-[10px] font-semibold normal-case opacity-95 sm:text-xs">
                  {t('kassaApp.tableWord')} {tableNumber}
                  {dineInFloorZone === FLOOR_PLAN_ZONE_TERRACE
                    ? `(${t('kassaApp.floorZoneTerraceShort')})`
                    : ''}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              aria-pressed={orderType === 'TAKEAWAY'}
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return
                selectOrderType('TAKEAWAY')
              }}
              onClick={() => selectOrderType('TAKEAWAY')}
              className={kassaPosOrderTypeButtonClass(orderType === 'TAKEAWAY')}
            >
              <span className={kassaSidebarActionLabelClass}>{t('kassaApp.orderTypeTakeaway')}</span>
            </button>
            <button
              type="button"
              aria-pressed={orderType === 'DELIVERY'}
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return
                selectOrderType('DELIVERY')
              }}
              onClick={() => selectOrderType('DELIVERY')}
              className={kassaPosOrderTypeButtonClass(orderType === 'DELIVERY')}
            >
              <span className={kassaSidebarActionLabelClass}>{t('kassaApp.orderTypeDelivery')}</span>
            </button>
          </div>
          {isTheLagoonTenant(tenant) ? (
            <div className={`flex ${kassaSidebarRowGapClass}`}>
              <button
                type="button"
                data-testid="kassa-quick-menu"
                aria-pressed={kassaQuickMenuVisible}
                onClick={toggleKassaQuickMenu}
                title={t('kassaApp.quickMenu')}
                className={kassaLagoonSidebarUtilityBtnClass(kassaQuickMenuVisible)}
              >
                <span className="max-w-full whitespace-nowrap text-center text-[13px] font-medium leading-none tracking-[0.02em]">
                  {t('kassaApp.quickMenu')}
                </span>
              </button>
              {showSidebarOpRekeningButton ? (
                <button
                  type="button"
                  data-testid="kassa-sidebar-op-rekening"
                  onPointerDown={() => prefetchKassaNameTabs(tenant)}
                  onClick={openNameAccountModalFromSidebar}
                  title={t('kassaOnAccount.title')}
                  aria-label={t('kassaOnAccount.title')}
                  className={kassaLagoonSidebarUtilityBtnClass(false)}
                >
                  <span className="max-w-full whitespace-nowrap text-center text-[13px] font-medium leading-none tracking-[0.02em]">
                    {t('kassaOnAccount.title')}
                  </span>
                </button>
              ) : null}
              <button
                type="button"
                aria-pressed={numpadPanelVisible}
                data-testid="kassa-numpad-toggle"
                title={t('kassaApp.numpadToggle')}
                aria-label={t('kassaApp.numpadToggle')}
                onClick={() => {
                  playClick()
                  setNumpadPanelVisible((v) => !v)
                }}
                className={kassaLagoonSidebarUtilityBtnClass(numpadPanelVisible)}
              >
                <span className="max-w-full whitespace-nowrap text-center text-[13px] font-medium leading-none tracking-[0.02em]">
                  {t('kassaApp.numpadToggle')}
                </span>
              </button>
            </div>
          ) : null}
          {orderType === 'DINE_IN' && tableNumber ? (
            <button
              type="button"
              title={t('kassaApp.clearTableBanner')}
              aria-label={t('kassaApp.clearTableBanner')}
              onClick={() => {
                playClick()
                setTableNumber('')
              }}
              className="mt-1 flex w-full items-center justify-center gap-1 rounded-lg border border-red-500/40 bg-red-950/40 py-1 text-[11px] font-bold text-red-200 transition-colors hover:bg-red-600/30 active:bg-red-600/50"
            >
              <span aria-hidden></span>
              {t('kassaApp.clearTableBanner')}
            </button>
          ) : null}
        </div>
        </div>

        {/* Cart / numpad (toggle via footer) */}
        <div
          data-testid={kassaLight && !kassaPosLuxury ? 'kassa-light-cart-vak' : undefined}
          className={`flex min-h-0 flex-1 flex-col touch-pan-y ${
            kassaLight && !kassaPosLuxury
              ? `${KASSA_LIGHT_CART_VAK_CLASS} ${KASSA_LIGHT_CART_VAK_SHELL} ${kassaLayoutPlateBgClass('light')}`
              : 'overflow-hidden'
          } ${
            kassaSidebarToolsSlidePanel && !kassaSidebarToolsOpen
              ? `pt-10 ${
                  kassaAppearanceDark
                    ? kassaLayout === 'speels'
                      ? 'px-2 pb-1'
                      : 'px-3'
                    : 'px-2.5'
                }`
              : kassaAppearanceDark
                ? kassaLayout === 'speels'
                  ? 'px-2 pt-1 pb-1'
                  : 'px-3 pt-1'
                : 'px-2.5 pt-1.5'
          }`}
        >
            <div
              className={`flex min-h-0 flex-1 flex-col overflow-hidden ${
                kassaLayout === 'speels' ? `${KASSA_SPEELS_SIDEBAR_CART_VAK_CLASS} px-2 py-1.5` : ''
              }`}
            >
              {sidebarShowsLegacyParkedHeader ? (
                <div
                  className={
                    parkedOnlySidebarView
                      ? 'mb-2 flex min-h-0 flex-1 flex-col overflow-hidden'
                      : 'mb-2 max-h-[min(38vh,11rem)] shrink-0 overflow-y-auto overscroll-y-contain'
                  }
                  data-testid="kassa-table-order-lines"
                >
                  <p className={`mb-1 shrink-0 text-xs font-bold uppercase tracking-wide ${ui.numpadMeta}`}>
                    {sidebarTableOrderSectionLabel}
                  </p>
                  <div
                    className={
                      parkedOnlySidebarView
                        ? 'min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-y-contain'
                        : 'space-y-1'
                    }
                  >
                    {parkedLinesByCategory.map(renderParkedOnTableLine)}
                  </div>
                </div>
              ) : null}
              {kassaAppearanceDark ? (
              <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
              {sidebarShowsOrderPanel ? (
              <div
                className={`flex min-h-0 flex-1 flex-col overflow-hidden ${KASSA_NUMPAD_CART_RECESS_MOTION} ${
                  numpadPanelVisible ? 'pointer-events-none opacity-[0.28]': 'opacity-100'
                } ${
                  kassaSidebarFooterTier === 'comfort'? 'gap-2': kassaSidebarFooterTier === 'compact'? 'gap-1.5': 'gap-1'
                }`}
              >
              {showParkedTableLinesInSidebar && sidebarShowsOrderPanel ? (
                <div
                  className={
                    cart.length === 0
                      ? 'min-h-0 flex-1 overflow-y-auto overscroll-y-contain'
                      : 'max-h-[min(20vh,6.5rem)] shrink-0 overflow-y-auto overscroll-y-contain'
                  }
                  data-testid="kassa-table-order-lines"
                >
                  <p className={`mb-1 text-xs font-bold uppercase tracking-wide ${ui.numpadMeta}`}>
                    {sidebarTableOrderSectionLabel}
                  </p>
                  <div className="space-y-1">
                    {parkedLinesByCategory.map(renderParkedOnTableLine)}
                  </div>
                </div>
              ) : null}
              {cart.length > 0 ? (
                <>
              <p className={sidebarCartSectionLabelClass}>{t('kassaApp.cartNewLinesSection')}</p>
              <div
                ref={cartLinesScrollRef}
                className={sidebarCartLinesScrollClass}
                data-testid="kassa-cart-lines"
              >
                {cartLinesByCategory.map(renderSidebarCartLine)}
              </div>
                </>
              ) : null}
              </div>
              ) : null}
              <div
                className={`absolute inset-0 z-[3] flex min-h-0 flex-col justify-end overflow-hidden ${KASSA_NUMPAD_PANEL_SLIDE_MOTION} ${
                  numpadPanelVisible ? 'translate-y-0 pointer-events-auto': 'translate-y-full pointer-events-none'
                }`}
                data-testid="kassa-numpad-panel"
                aria-hidden={!numpadPanelVisible}
              >
              <div className="flex min-h-[15rem] flex-1 flex-col justify-end">
              <div className={`mb-3 flex shrink-0 items-center gap-2.5 rounded-xl px-2.5 py-2 ${ui.numpadBarBg}`}>
                <div className="flex min-w-0 w-full flex-col justify-center gap-0.5">
                  {!kassaAppearanceDark ? (
                    <p
                      className={`truncate whitespace-nowrap text-right text-xs font-semibold leading-tight tracking-tight sm:text-sm ${ui.numpadMeta}`}
                      title={numpadHeaderDateLabel}
                      aria-live="polite"
                    >
                      {numpadHeaderDateLabel}
                    </p>
                  ) : null}
                  <input
                    type="text"
                    value={numpadValue}
                    readOnly
                    aria-label={t('kassaApp.numpadPlaceholder')}
                    className={`w-full min-w-0 border-none bg-transparent text-right text-2xl font-bold outline-none sm:text-3xl ${ui.numpadInput}`}
                  />
                </div>
              </div>
              <div
                className={`grid shrink-0 grid-cols-4 touch-manipulation select-none [grid-template-rows:repeat(4,minmax(2.75rem,1fr))] ${
                  kassaAppearanceDark ? 'gap-2.5': 'gap-2'
                }`}
                onClick={(e) => {
                  const el = (e.target as HTMLElement).closest('[data-kassa-numpad-key]')
                  if (!el || !(el instanceof HTMLElement)) return
                  const k = el.dataset.kassaNumpadKey
                  if (k) handleNumpad(k)
                }}
              >
                {KASSA_NUMPAD_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    data-kassa-numpad-key={key}
                    className={
                      kassaAppearanceDark
                        ? ui.numpadKeyNum
                        : `min-h-[2.75rem] rounded-xl font-bold text-2xl shadow-sm touch-manipulation active:brightness-95 ${
                            key === 'C' || ['+', '-', '×', '='].includes(key)
                              ? 'bg-[#3C4D6B] text-white hover:bg-[#2D3A52]'
                              : ui.numpadKeyNum
                          }`
                    }
                  >
                    {key}
                  </button>
                ))}
              </div>
              {numpadPanelVisible && kassaNumpadShowsCustomLinePanel(numpadValue) && (
                <>
                  <KassaNumpadOskLineNoteInput
                    value={numpadLineNote}
                    onValueChange={setNumpadLineNote}
                    placeholder={t('kassaApp.numpadLineNotePlaceholder')}
                    className={
                      kassaAppearanceDark
                        ? `mt-3 w-full shrink-0 rounded-xl border border-[#3d3d3d] bg-[#121212] px-3 py-2 text-sm text-zinc-50 outline-none ${KASSA_POS_BTN_SHAPE}`
                        : 'mt-3 w-full shrink-0 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-[#3C4D6B]'
                    }
                  />
                  <button
                    type="button"
                    data-testid="kassa-add-custom-amount"
                    onClick={addCustomAmount}
                    disabled={
                      !kassaNumpadCustomLineCanAdd(
                        parseKassaNumpadAmount(numpadValue),
                        numpadLineNote,
                      )
                    }
                    className={
                      kassaAppearanceDark
                        ? kassaClassicDark
                          ? `mt-2 shrink-0 touch-manipulation rounded-xl py-4 text-base font-bold disabled:opacity-40 ${KASSA_CLASSIC_ACTION_BTN_FACE_ON}`
                          : `mt-2 shrink-0 touch-manipulation py-4 font-bold text-base disabled:opacity-40 ${kassaPosLuxury ? kassaPosButtonClass(false, posChrome) : kassaPosButtonClass(true, posChrome)}`
                        : 'mt-2 shrink-0 touch-manipulation py-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-lg active:brightness-95 disabled:opacity-40'
                    }
                  >
                    {t('kassaApp.addAmount').replace(
                      '{amount}',
                      (parseKassaNumpadAmount(numpadValue) ?? 0).toFixed(2),
                    )}
                  </button>
                </>
              )}
              </div>
              </div>
              </div>
              ) : (
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {sidebarShowsOrderPanel ? (
              <div
                className={`flex min-h-0 flex-1 flex-col overflow-hidden ${
                  kassaSidebarFooterTier === 'comfort'? 'gap-2': kassaSidebarFooterTier === 'compact'? 'gap-1.5': 'gap-1'
                }`}
              >
              <div
                  className={`flex shrink-0 items-center justify-end gap-2 rounded-lg px-2 py-1 ${ui.numpadBarBg}`}
                >
                  <p
                    className={`min-w-0 w-full truncate whitespace-nowrap text-right text-[11px] font-semibold leading-tight tracking-tight ${ui.numpadMeta}`}
                    title={numpadHeaderDateLabel}
                    aria-live="polite"
                  >
                    {numpadHeaderDateLabel}
                  </p>
                </div>
              {showParkedTableLinesInSidebar && sidebarShowsOrderPanel ? (
                <div
                  className={
                    cart.length === 0
                      ? 'min-h-0 flex-1 overflow-y-auto overscroll-y-contain'
                      : 'max-h-[min(20vh,6.5rem)] shrink-0 overflow-y-auto overscroll-y-contain'
                  }
                  data-testid="kassa-table-order-lines"
                >
                  <p className={`mb-1 text-xs font-bold uppercase tracking-wide ${ui.numpadMeta}`}>
                    {sidebarTableOrderSectionLabel}
                  </p>
                  <div className="space-y-1">
                    {parkedLinesByCategory.map(renderParkedOnTableLine)}
                  </div>
                </div>
              ) : null}
              {cart.length > 0 ? (
                <>
              <p className={sidebarCartSectionLabelClass}>{t('kassaApp.cartNewLinesSection')}</p>
              <div
                ref={cartLinesScrollRef}
                className={sidebarCartLinesScrollClass}
                data-testid="kassa-cart-lines"
              >
                {cartLinesByCategory.map(renderSidebarCartLine)}
              </div>
                </>
              ) : null}
            </div>
              ) : null}
              {numpadPanelVisible ? (
              <div
                className={`flex flex-col justify-end touch-manipulation ${
                  cart.length > 0 ? 'max-h-[min(42vh,13rem)] shrink-0': 'min-h-[15rem] flex-1'
                }`}
                data-testid="kassa-numpad-panel"
              >
              <div className={`mb-3 flex shrink-0 items-center gap-2.5 rounded-xl px-2.5 py-2 ${ui.numpadBarBg}`}>
                <div className="flex min-w-0 w-full flex-col justify-center gap-0.5">
                  {!kassaAppearanceDark ? (
                    <p
                      className={`truncate whitespace-nowrap text-right text-xs font-semibold leading-tight tracking-tight sm:text-sm ${ui.numpadMeta}`}
                      title={numpadHeaderDateLabel}
                      aria-live="polite"
                    >
                      {numpadHeaderDateLabel}
                    </p>
                  ) : null}
                  <input
                    type="text"
                    value={numpadValue}
                    readOnly
                    aria-label={t('kassaApp.numpadPlaceholder')}
                    className={`w-full min-w-0 border-none bg-transparent text-right text-2xl font-bold outline-none sm:text-3xl ${ui.numpadInput}`}
                  />
                </div>
              </div>
              <div
                className="grid shrink-0 grid-cols-4 gap-2 touch-manipulation select-none [grid-template-rows:repeat(4,minmax(2.75rem,1fr))]"
                onClick={(e) => {
                  const el = (e.target as HTMLElement).closest('[data-kassa-numpad-key]')
                  if (!el || !(el instanceof HTMLElement)) return
                  const k = el.dataset.kassaNumpadKey
                  if (k) handleNumpad(k)
                }}
              >
                {KASSA_NUMPAD_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    data-kassa-numpad-key={key}
                    className={`min-h-[2.75rem] rounded-xl font-bold text-2xl shadow-sm touch-manipulation active:brightness-95 ${
                      key === 'C' || ['+', '-', '×', '='].includes(key)
                        ? 'bg-[#3C4D6B] text-white hover:bg-[#2D3A52]'
                        : ui.numpadKeyNum
                    }`}
                  >
                    {key}
                  </button>
                ))}
              </div>
              {numpadPanelVisible && kassaNumpadShowsCustomLinePanel(numpadValue) && (
                <>
                  <KassaNumpadOskLineNoteInput
                    value={numpadLineNote}
                    onValueChange={setNumpadLineNote}
                    placeholder={t('kassaApp.numpadLineNotePlaceholder')}
                    className="mt-3 w-full shrink-0 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-[#3C4D6B]"
                  />
                  <button
                    type="button"
                    data-testid="kassa-add-custom-amount"
                    onClick={addCustomAmount}
                    disabled={
                      !kassaNumpadCustomLineCanAdd(
                        parseKassaNumpadAmount(numpadValue),
                        numpadLineNote,
                      )
                    }
                    className="mt-2 shrink-0 touch-manipulation py-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-lg active:brightness-95 disabled:opacity-40"
                  >
                    {t('kassaApp.addAmount').replace(
                      '{amount}',
                      (parseKassaNumpadAmount(numpadValue) ?? 0).toFixed(2),
                    )}
                  </button>
                </>
              )}
              </div>
              ) : null}
              </div>
              )}
            </div>
        </div>

        {/* Totaal + knoppen — zelfde flow/labels als vóór UI-pass; donker = alleen POS-styling */}
        {kassaPosLuxury ? (
          <div
            className={`sticky bottom-0 z-10 shrink-0 border-t ${KASSA_POS_RULE_BLACK} ${kassaPlateBgClass} ${
              isTheLagoonTenant(tenant)
                ? 'px-2 py-1.5 space-y-1.5'
                : kassaWide1024Chrome
                  ? 'px-2 py-1 space-y-1'
                  : kassa15InchLayoutChrome
                    ? 'px-2 py-1.5 space-y-1.5'
                    : kassaCompactChrome
                      ? 'px-2.5 py-2 space-y-2'
                      : 'px-3 py-2.5 space-y-2.5'
            }`}
          >
            <div
              className={`flex w-full touch-manipulation select-none ${kassaCompactChrome ? 'gap-2': 'gap-3'} ${
                isTheLagoonTenant(tenant)
                  ? 'min-h-[5.25rem]'
                  : kassaWide1024Chrome
                    ? KASSA_WIDE1024_FOOTER_TOTAL_ROW_MIN_H
                    : kassa15InchLayoutChrome
                      ? KASSA_WIDE15_FOOTER_TOTAL_ROW_MIN_H
                      : kassaSidebarFooterBtnMinHClass
              }`}
            >
              {isTheLagoonTenant(tenant) ? null : (
              <button
                type="button"
                data-testid="kassa-quick-menu"
                aria-pressed={kassaQuickMenuVisible}
                onClick={toggleKassaQuickMenu}
                className={`${kassaSidebarFooterBtnFlexClass} px-2 ${kassaSidebarFooterLeftCol} ${kassaPosButtonClass(kassaQuickMenuVisible, posChrome)} ${
                  kassaWide1024Chrome
                    ? 'h-full min-h-[3.75rem] self-stretch'
                    : kassa15InchLayoutChrome
                      ? 'h-full min-h-[4.25rem] self-stretch'
                      : ''
                }`}
                title={t('kassaApp.quickMenu')}
              >
                <span className={kassaSidebarFooterLeftLabelClass}>{t('kassaApp.quickMenu')}</span>
              </button>
              )}
              <div
                role="status"
                aria-live="polite"
                className={`flex min-w-0 flex-1 ${kassaPosRaisedStripClass(posChrome)} ${
                  kassaWide1024Chrome
                    ? 'flex-col items-center justify-center gap-0.5 px-1.5 py-1.5 min-h-[3.75rem] text-center'
                    : `items-center justify-between gap-1.5 px-2 ${
                        kassa15InchLayoutChrome ? 'min-h-[4.25rem]' : ''
                      }`
                }`}
              >
                <span
                  className={`font-bold tracking-[0.04em] ${ui.numpadMeta} ${
                  isTheLagoonTenant(tenant)
                    ? 'text-xl sm:text-2xl'
                    : kassaWide1024Chrome
                      ? 'shrink-0 text-xs leading-none'
                    : kassa15InchLayoutChrome
                      ? 'shrink-0 text-lg leading-none'
                      : 'shrink-0 text-base sm:text-lg'
                }`}
                >
                  {t('kassaApp.cartTotal')}
                </span>
                <span
                  className={`font-bold tabular-nums tracking-tight ${ui.priceAccentClass} ${
                    kassaWide1024Chrome
                      ? 'shrink-0 text-[1.25rem] leading-none'
                      : `min-w-0 truncate text-right ${
                          isTheLagoonTenant(tenant)
                            ? 'text-3xl sm:text-[2.15rem]'
                            : kassa15InchLayoutChrome
                              ? 'text-[1.55rem] leading-none'
                              : kassaCompactChrome || kassaSidebarFooterTier !== 'dense'
                                ? 'text-2xl sm:text-[1.65rem]'
                                : 'text-xl'
                        }`
                  }`}
                >
                  €{payableTotal.toFixed(2)}
                </span>
              </div>
            </div>
            <div
              className={`grid grid-cols-3 touch-manipulation select-none ${
                kassaWide1024Chrome ? 'gap-1.5' : kassaCompactChrome ? 'gap-2' : 'gap-3'
              }`}
            >
              {kassaThermalPrintDisabled ? (
              <span className="min-h-0" aria-hidden />
              ) : kassaFooterDrawerButton ? (
              <button
                type="button"
                data-testid="kassa-open-drawer"
                onClick={() => {
                  playClick()
                  void openCashDrawer(printAgentSendContext)
                }}
                className={`${kassaSidebarFooterBtnFlexClass} px-1 ${kassaPosButtonClass(false, posChrome)} ${kassaSidebarFooterBtnMinHClass}`}
                title={t('kassaApp.drawerOpen')}
              >
                <span className={kassaSidebarActionLabelClass}>{t('kassaApp.drawerOpen')}</span>
              </button>
              ) : (
              <button
                type="button"
                data-testid="kassa-btw-bon"
                disabled={
                  !lastOrder ||
                  btwBonPrinting ||
                  (lastOrder != null && btwBonPrintedOrderKey === kassaPaidReceiptGuardKey(lastOrder))
                }
                onClick={() => {
                  if (
                    !lastOrder ||
                    (btwBonPrintedOrderKey === kassaPaidReceiptGuardKey(lastOrder))
                  ) {
                    setThermalPrintBanner({
                      variant: 'error',
                      message: t('kassaApp.btwBonNoOrder'),
                    })
                    return
                  }
                  setShowBtwBonModal(true)
                }}
                className={`${kassaSidebarFooterBtnFlexClass} px-1 disabled:pointer-events-none disabled:opacity-45 ${kassaPosButtonClass(false, posChrome)} ${kassaSidebarFooterBtnMinHClass}`}
                title={t('kassaApp.btwBonTitle')}
              >
                <span className={kassaSidebarActionLabelClass}>{t('kassaApp.btwBon')}</span>
              </button>
              )}
              {!kassaThermalPrintDisabled ? (
              <button
                type="button"
                onClick={() => {
                  void printDraftBonFromCart({ draftCopies: 1 })
                }}
                disabled={draftBonLineItems.length === 0 || draftBonPrinting}
                className={`${kassaSidebarFooterBtnFlexClass} px-1 ${kassaPosButtonClass(false, posChrome)} ${kassaSidebarFooterBtnMinHClass}`}
                title={t('kassaApp.cartBonTitle')}
                aria-label={t('kassaApp.cartBonTitle')}
              >
                <span className={kassaSidebarActionLabelClass}>{t('kassaApp.cartBon')}</span>
              </button>
              ) : (
              <span className="min-h-0" aria-hidden />
              )}
              {showSidebarOpRekeningButton || isTheLagoonTenant(tenant) ? (
                <span className="min-h-0" aria-hidden />
              ) : (
                <button
                  type="button"
                  onClick={clearCart}
                  disabled={billLines.length === 0}
                  className={`${kassaSidebarFooterBtnFlexClass} px-1 ${KASSA_BLONKYS_KEEP_CHROME_CLASS} ${kassaPosRemoveButtonClass(posChrome)} ${kassaSidebarFooterBtnMinHClass}`}
                  title={t('kassaApp.remove')}
                  aria-label={t('kassaApp.remove')}
                >
                  <span className={kassaSidebarActionLabelClass}>{t('kassaApp.remove')}</span>
                </button>
              )}
            </div>
            {showSidebarOpRekeningButton && !isTheLagoonTenant(tenant) ? (
              <div
                className={`grid w-full grid-cols-2 touch-manipulation select-none ${
                  kassaWide1024Chrome ? 'gap-1.5' : kassaCompactChrome ? 'gap-2' : 'gap-3'
                }`}
              >
                <button
                  type="button"
                  data-testid="kassa-sidebar-op-rekening"
                  onPointerDown={() => prefetchKassaNameTabs(tenant)}
                  onClick={openNameAccountModalFromSidebar}
                  className={`flex min-w-0 items-center justify-center overflow-hidden ${kassaSidebarPairBtnMinH} ${kassaPosButtonClass(false, posChrome)}`}
                  title={t('kassaOnAccount.title')}
                  aria-label={t('kassaOnAccount.title')}
                >
                  <span className={kassaSidebarPairLabelClass}>{t('kassaOnAccount.title')}</span>
                </button>
                {isTheLagoonTenant(tenant) ? (
                  <span className={`min-w-0 ${kassaSidebarPairBtnMinH}`} aria-hidden />
                ) : (
                <button
                  type="button"
                  onClick={clearCart}
                  disabled={billLines.length === 0}
                  className={`flex min-w-0 items-center justify-center overflow-hidden ${kassaSidebarPairBtnMinH} ${KASSA_BLONKYS_KEEP_CHROME_CLASS} ${kassaPosRemoveButtonClass(posChrome)}`}
                  title={t('kassaApp.remove')}
                  aria-label={t('kassaApp.remove')}
                >
                  <span className={kassaSidebarPairLabelClass}>{t('kassaApp.remove')}</span>
                </button>
                )}
              </div>
            ) : null}
            {orderType === 'DINE_IN' && tableNumber && cart.length > 0 && (
              <div className="flex w-full gap-2.5 touch-manipulation select-none" data-testid="kassa-park-table-split">
                {kassaThermalPrintDisabled ? (
                <button
                  type="button"
                  onClick={() => parkOrder({ printKitchen: false, printKassaSlip: false })}
                  title={t('kassaApp.parkTableAdd')}
                  aria-label={t('kassaApp.parkTableAdd')}
                  className={`w-full font-semibold flex items-center justify-center text-center px-2 py-3 ${kassaSxgaInlineBtnLabelClass} ${kassaPosButtonClass(false, posChrome)} ${
                    kassaCompactChrome ? 'min-h-[2.875rem]': 'min-h-[2.5rem]'
                  }`}
                >
                  {t('kassaApp.parkTableAdd')}
                </button>
                ) : (
                <>
                <button
                  type="button"
                  onClick={() => parkOrder({ printKitchen: true, printKassaSlip: false })}
                  title={t('kassaApp.parkTableKitchenBonAria')}
                  aria-label={t('kassaApp.parkTableKitchenBonAria')}
                  className={`min-w-0 flex-1 font-semibold flex items-center justify-center text-center px-2 py-3 ${kassaSxgaInlineBtnLabelClass} ${kassaPosButtonClass(false, posChrome)} ${
                    kassaCompactChrome ? 'min-h-[2.875rem]': 'min-h-[2.5rem]'
                  }`}
                >
                  {t('kassaApp.parkTableAdd')}
                </button>
                <button
                  type="button"
                  onClick={() => parkOrder({ printKitchen: false, printKassaSlip: true })}
                  title={t('kassaApp.parkTableKassaBonAria')}
                  aria-label={t('kassaApp.parkTableKassaBonAria')}
                  className={`min-w-0 flex-1 font-semibold flex flex-col items-center justify-center gap-0.5 text-center px-2 py-2 ${kassaSxgaInlineBtnLabelClass} ${kassaPosButtonClass(false, posChrome)} ${
                    kassaCompactChrome ? 'min-h-[2.875rem]': 'min-h-[2.5rem]'
                  }`}
                >
                  <span>{t('kassaApp.parkTableAdd')}</span>
                  <span className="text-[10px] font-bold uppercase tracking-wide opacity-90">
                    {t('kassaApp.parkTableAddPrint')}
                  </span>
                </button>
                </>
                )}
              </div>
            )}
            <div
              className={`flex touch-manipulation select-none ${
                kassaWide1024Chrome ? 'gap-1.5' : kassaCompactChrome ? 'gap-2' : 'gap-2.5'
              }`}
            >
              {isTheLagoonTenant(tenant) ? null : (
              <button
                type="button"
                aria-pressed={numpadPanelVisible}
                data-testid="kassa-numpad-toggle"
                title={t('kassaApp.numpadToggle')}
                aria-label={t('kassaApp.numpadToggle')}
                onClick={() => {
                  playClick()
                  setNumpadPanelVisible((v) => !v)
                }}
                className={`${kassaSidebarFooterBtnFlexClass} px-2 ${kassaSidebarFooterLeftCol} ${
                  kassaLayout === 'speels'
                    ? kassaSpeelsGrayUtilityButtonClass(numpadPanelVisible)
                    : kassaPosButtonClass(numpadPanelVisible, posChrome)
                } ${
                  kassaWide1024Chrome
                    ? 'min-h-[3.2rem] py-1.5'
                    : kassa15InchLayoutChrome
                      ? 'min-h-[3.5rem] py-2'
                      : kassaCompactChrome
                        ? 'min-h-[4rem] py-3.5'
                        : 'min-h-[3.5rem] py-3'
                }`}
              >
                <span className={kassaSidebarFooterLeftLabelClass}>{t('kassaApp.numpadToggle')}</span>
              </button>
              )}
              <button
                type="button"
                data-testid="kassa-checkout"
                onClick={() => {
                  if (billLines.length === 0) return
                  requestCheckout()
                }}
                disabled={billLines.length === 0 || payInFlight}
                className={`min-w-0 flex-1 ${kassaSidebarFooterBtnFlexClass} ${KASSA_BLONKYS_KEEP_CHROME_CLASS} ${kassaPosCheckoutButtonClass(posChrome)} ${
                  isTheLagoonTenant(tenant)
                    ? 'min-h-[4.25rem] py-3 text-2xl font-bold'
                    : kassaWide1024Chrome
                      ? 'min-h-[3.2rem] py-1.5 text-base font-bold'
                    : kassa15InchLayoutChrome
                      ? 'min-h-[3.6rem] py-2 text-lg font-bold'
                      : kassaSxgaDenseTiles
                      ? 'min-h-[4rem] py-3.5 text-xl font-bold'
                    : kassaCompactChrome
                        ? 'min-h-[4rem] py-3.5 text-lg'
                        : 'min-h-[3.5rem] py-3 text-lg'
                }`}
              >
                {t('kassaApp.checkout')}
              </button>
            </div>
          </div>
        ) : (
          <div className={`shrink-0 border-t ${
            kassa15InchLayoutChrome ? 'px-2 py-1.5 space-y-1.5' : 'px-3 py-2.5 space-y-2.5'
          } ${
            kassaClassicDark
              ? 'border-zinc-700'
              : kassaLight
                ? 'border-gray-200 bg-white'
                : 'border-gray-200'
          }`}>
            <div
              className={`flex w-full gap-2 ${kassaSidebarFooterBtnMinHClass}`}
            >
              <button
                type="button"
                data-testid="kassa-quick-menu"
                aria-pressed={kassaQuickMenuVisible}
                onClick={toggleKassaQuickMenu}
                className={`flex items-center justify-center rounded-xl px-3 py-2 leading-tight ${kassaSidebarFooterLeftCol} ${
                  kassaLight ? '' : 'text-xs font-bold'
                } ${
                  kassaLight
                    ? kassaQuickMenuVisible
                      ? KASSA_LIGHT_BTN_FACE_ON
                      : KASSA_LIGHT_BTN_FACE
                    : kassaQuickMenuVisible
                      ? KASSA_CLASSIC_ACTION_BTN_FACE_ON
                      : KASSA_CLASSIC_ACTION_BTN_FACE
                }`}
                title={t('kassaApp.quickMenu')}
              >
                <span className={kassaLight ? kassaSidebarFooterLeftLabelClass : undefined}>
                  {t('kassaApp.quickMenu')}
                </span>
              </button>
              <div
                role="status"
                aria-live="polite"
                className={`flex min-w-0 flex-1 rounded-xl ${
                  kassaWide1024Chrome
                    ? 'flex-col items-center justify-center gap-0.5 px-1.5 py-1.5 text-center'
                    : 'items-center justify-between gap-2 px-2.5 py-2'
                } ${
                  kassaClassicDark
                    ? 'border border-zinc-600 bg-[#151a21]'
                    : 'border border-gray-200 bg-gray-50'
                }`}
              >
                <span
                  className={
                    kassaWide1024Chrome
                      ? `text-xs font-bold leading-none ${ui.numpadMeta}`
                      : kassaLight
                      ? 'text-base font-bold leading-tight text-gray-800 sm:text-lg'
                      : `text-sm font-bold ${ui.numpadMeta}`
                  }
                >
                  {t('kassaApp.cartTotal')}
                </span>
                <span
                  className={`font-bold tabular-nums ${
                    kassaWide1024Chrome
                      ? 'shrink-0 text-[1.25rem] leading-none'
                      : 'truncate text-right'
                  } ${
                    kassaClassicDark
                      ? 'text-xl text-red-500'
                      : kassaLight
                        ? 'text-2xl text-green-600 sm:text-[1.65rem]'
                        : 'text-xl text-black'
                  }`}
                >
                  €{payableTotal.toFixed(2)}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 touch-manipulation select-none">
              {kassaThermalPrintDisabled ? (
              <span className="min-h-0" aria-hidden />
              ) : kassaFooterDrawerButton ? (
              <button
                type="button"
                data-testid="kassa-open-drawer-classic"
                onClick={() => {
                  playClick()
                  void openCashDrawer(printAgentSendContext)
                }}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl active:brightness-95 ${
                  kassaLight
                    ? KASSA_LIGHT_BTN_FACE
                    : KASSA_CLASSIC_ACTION_BTN_FACE
                } ${kassaSidebarFooterBtnMinHClass}`}
                title={t('kassaApp.drawerOpen')}
              >
                <span className={kassaSidebarActionLabelClass}>{t('kassaApp.drawerOpen')}</span>
              </button>
              ) : (
              <button
                type="button"
                data-testid="kassa-btw-bon-classic"
                disabled={
                  !lastOrder ||
                  btwBonPrinting ||
                  (lastOrder != null && btwBonPrintedOrderKey === kassaPaidReceiptGuardKey(lastOrder))
                }
                onClick={() => {
                  if (
                    !lastOrder ||
                    (btwBonPrintedOrderKey === kassaPaidReceiptGuardKey(lastOrder))
                  ) {
                    setThermalPrintBanner({
                      variant: 'error',
                      message: t('kassaApp.btwBonNoOrder'),
                    })
                    return
                  }
                  setShowBtwBonModal(true)
                }}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl active:brightness-95 disabled:pointer-events-none disabled:opacity-45 ${
                  kassaLight
                    ? KASSA_LIGHT_BTN_FACE
                    : KASSA_CLASSIC_ACTION_BTN_FACE
                } ${kassaSidebarFooterBtnMinHClass}`}
                title={t('kassaApp.btwBonTitle')}
              >
                <span className={kassaSidebarActionLabelClass}>{t('kassaApp.btwBon')}</span>
              </button>
              )}
              {!kassaThermalPrintDisabled ? (
              <button
                type="button"
                onClick={() => { void printDraftBonFromCart({ draftCopies: 1 }) }}
                disabled={draftBonLineItems.length === 0 || draftBonPrinting}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl active:brightness-95 disabled:pointer-events-none ${
                  kassaLight
                    ? `${KASSA_LIGHT_BTN_FACE} disabled:opacity-100`
                    : `${KASSA_CLASSIC_ACTION_BTN_FACE} disabled:opacity-100`
                } ${kassaSidebarFooterBtnMinHClass}`}
              >
                <span className={kassaSidebarActionLabelClass}>{t('kassaApp.cartBon')}</span>
              </button>
              ) : (
              <span className="min-h-0" aria-hidden />
              )}
              {showSidebarOpRekeningButton ? (
                <span className="min-h-0" aria-hidden />
              ) : (
                <button
                  type="button"
                  onClick={clearCart}
                  disabled={billLines.length === 0}
                  className={`flex flex-col items-center justify-center gap-1 rounded-xl active:brightness-95 ${KASSA_BLONKYS_KEEP_CHROME_CLASS} ${KASSA_REMOVE_BTN_FACE} ${kassaSidebarFooterBtnMinHClass}`}
                >
                  <span className={kassaSidebarActionLabelClass}>{t('kassaApp.remove')}</span>
                </button>
              )}
            </div>
            {showSidebarOpRekeningButton ? (
              <div
                className={`grid w-full grid-cols-2 touch-manipulation select-none ${
                  kassaWide1024Chrome ? 'gap-1.5' : 'gap-2'
                }`}
              >
                <button
                  type="button"
                  data-testid="kassa-sidebar-op-rekening-classic"
                  onPointerDown={() => prefetchKassaNameTabs(tenant)}
                  onClick={openNameAccountModalFromSidebar}
                  className={`flex min-w-0 items-center justify-center overflow-hidden rounded-xl active:brightness-95 ${
                    kassaLight ? KASSA_LIGHT_BTN_FACE : KASSA_CLASSIC_ACTION_BTN_FACE
                  } disabled:pointer-events-none disabled:opacity-45 ${kassaSidebarPairBtnMinH}`}
                  title={t('kassaOnAccount.title')}
                  aria-label={t('kassaOnAccount.title')}
                >
                  <span className={kassaSidebarPairLabelClass}>{t('kassaOnAccount.title')}</span>
                </button>
                <button
                  type="button"
                  onClick={clearCart}
                  disabled={billLines.length === 0}
                  className={`flex min-w-0 items-center justify-center overflow-hidden rounded-xl active:brightness-95 ${kassaSidebarPairBtnMinH} ${KASSA_BLONKYS_KEEP_CHROME_CLASS} ${KASSA_REMOVE_BTN_FACE}`}
                >
                  <span className={kassaSidebarPairLabelClass}>{t('kassaApp.remove')}</span>
                </button>
              </div>
            ) : null}
            {orderType === 'DINE_IN' && tableNumber && cart.length > 0 && (
              <div className="flex w-full gap-2 touch-manipulation select-none" data-testid="kassa-park-table-split">
                {kassaThermalPrintDisabled ? (
                <button
                  type="button"
                  onClick={() => parkOrder({ printKitchen: false, printKassaSlip: false })}
                  title={t('kassaApp.parkTableAdd')}
                  aria-label={t('kassaApp.parkTableAdd')}
                  className={`w-full rounded-xl px-2 py-2.5 text-center active:brightness-95 ${
                    kassaLight ? `${KASSA_LIGHT_SIDEBAR_ACTION_LABEL} ${KASSA_LIGHT_BTN_FACE}` : 'text-xs font-bold ' + KASSA_CLASSIC_ACTION_BTN_FACE
                  } ${kassaSidebarFooterBtnMinHClass}`}
                >
                  {t('kassaApp.parkTableAdd')}
                </button>
                ) : (
                <>
                <button
                  type="button"
                  onClick={() => parkOrder({ printKitchen: true, printKassaSlip: false })}
                  title={t('kassaApp.parkTableKitchenBonAria')}
                  aria-label={t('kassaApp.parkTableKitchenBonAria')}
                  className={`min-w-0 flex-1 rounded-xl px-2 py-2.5 text-center active:brightness-95 ${
                    kassaLight ? `${KASSA_LIGHT_SIDEBAR_ACTION_LABEL} ${KASSA_LIGHT_BTN_FACE}` : 'text-xs font-bold ' + KASSA_CLASSIC_ACTION_BTN_FACE
                  } ${kassaSidebarFooterBtnMinHClass}`}
                >
                  {t('kassaApp.parkTableAdd')}
                </button>
                <button
                  type="button"
                  onClick={() => parkOrder({ printKitchen: false, printKassaSlip: true })}
                  title={t('kassaApp.parkTableKassaBonAria')}
                  aria-label={t('kassaApp.parkTableKassaBonAria')}
                  className={`min-w-0 flex-1 flex flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-center active:brightness-95 ${
                    kassaLight ? `${KASSA_LIGHT_SIDEBAR_ACTION_LABEL} ${KASSA_LIGHT_BTN_FACE}` : 'text-xs font-bold ' + KASSA_CLASSIC_ACTION_BTN_FACE
                  } ${kassaSidebarFooterBtnMinHClass}`}
                >
                  <span>{t('kassaApp.parkTableAdd')}</span>
                  <span className="text-[10px] font-bold uppercase tracking-wide opacity-90">
                    {t('kassaApp.parkTableAddPrint')}
                  </span>
                </button>
                </>
                )}
              </div>
            )}
            <div className="flex gap-2.5 touch-manipulation select-none">
              <button
                type="button"
                aria-pressed={numpadPanelVisible}
                data-testid="kassa-numpad-toggle"
                title={t('kassaApp.numpadToggle')}
                aria-label={t('kassaApp.numpadToggle')}
                onClick={() => {
                  playClick()
                  setNumpadPanelVisible((v) => !v)
                }}
                className={`flex items-center justify-center rounded-xl font-bold ${kassaSidebarFooterLeftCol} ${
                  kassaLight
                    ? kassa15InchLayoutChrome
                      ? 'min-h-[3.25rem] py-2'
                      : 'min-h-[3.5rem] py-3'
                    : kassa15InchLayoutChrome
                      ? 'min-h-[3.25rem] py-2 text-sm'
                      : 'min-h-[3.5rem] py-3 text-sm sm:text-base'
                } ${
                  kassaLight
                    ? numpadPanelVisible
                      ? KASSA_LIGHT_BTN_FACE_ON
                      : KASSA_LIGHT_BTN_FACE
                    : numpadPanelVisible
                      ? KASSA_CLASSIC_ACTION_BTN_FACE_ON
                      : KASSA_CLASSIC_ACTION_BTN_FACE
                }`}
              >
                <span className={kassaLight ? kassaSidebarFooterLeftLabelClass : undefined}>
                  {t('kassaApp.numpadToggle')}
                </span>
              </button>
              <button
                type="button"
                data-testid="kassa-checkout"
                onClick={() => {
                  if (billLines.length === 0) return
                  requestCheckout()
                }}
                disabled={billLines.length === 0 || payInFlight}
                className={`flex min-w-0 flex-1 items-center justify-center ${KASSA_BLONKYS_KEEP_CHROME_CLASS} ${
                  kassaLight ? kassaLayoutCheckoutBtnClass('light') : 'rounded-xl bg-emerald-500 font-bold text-white hover:bg-emerald-600 disabled:bg-emerald-900/45'
                } ${
                  kassa15InchLayoutChrome ? 'min-h-[3.35rem] py-2.5 text-base font-bold' : 'min-h-[3.5rem] py-3 text-lg'
                }`}
              >
                {t('kassaApp.checkout')}
              </button>
            </div>
          </div>
        )}
        </div>
      </div>

      <KassaStaffSalesPickModal
        open={staffSalesPickOpen}
        listLoading={staffClockListLoading}
        staffList={staffClockList}
        busy={staffClockBusy}
        onClose={() => {
          playClick()
          setStaffSalesPickOpen(false)
          setKassaZoneTab(null)
        }}
        onPickStaff={(s) => startStaffSales(s)}
        hint={isTheLagoonTenant(tenant) ? t('staffClock.lagoonEveningPickHint') : undefined}
      />

      {kassaNameAccountV2 ? (
        <KassaNameAccountModal
          open={showNameAccountModal}
          tenant={tenant}
          catalog={{ settings: tenantInfo, categories, products }}
          cart={cart}
          cartTotalIncl={cartRoundTotalIncl}
          orderType={orderType}
          tableNumber={String(tableNumber ?? '')}
          floorPlanZone={orderType === 'DINE_IN' && tableNumber ? dineInFloorZone : undefined}
          staffId={activeKassaStaff?.id ?? null}
          ownerCanDeleteOpenTab={ownerCanDeleteOpenNameTab}
          onClose={() => setShowNameAccountModal(false)}
          onCommitted={() => {
            setCart([])
            setTableOrderLinesInSidebar(false)
          }}
          onPaymentSuccess={(receipt) => {
            clearSuccessAutoCloseTimer()
            setSuccessModalAutoCloseMs(undefined)
            clearLastOrderOnSuccessCloseRef.current = false
            setLastOrder(receipt)
            setShowSuccessModal(true)
          }}
        />
      ) : null}

      <KassaOwnerPinOverlay
        open={hamburgerMenuPinOpen}
        tenant={lagoonPinTenantSlug}
        zIndex={KASSA_OWNER_PIN_OVERLAY_MENU_Z}
        title={t('pinGate.ownerPinTitle')}
        onCancel={() => setHamburgerMenuPinOpen(false)}
        onVerified={() => {
          setHamburgerMenuPinOpen(false)
          setHamburgerOpen(true)
          setHamburgerSubOpen(null)
        }}
      />

      <KassaStaffClockModal
        open={staffClockOpen}
        quickFocus={staffClockQuickFocus}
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
          setStaffClockQuickFocus(null)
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

      {staffClockSummary ? (
        <KassaStaffSalesSummaryModal
          lagoonStack={isTheLagoonTenant(tenant)}
          summary={staffClockSummary}
          onPrint={() => void printStaffClockSalesSummary()}
          onClose={() => {
            playClick()
            setStaffClockSummary(null)
          }}
        />
      ) : null}

      {optionsModal ? (
        <KassaProductOptionsModal
          model={optionsModal}
          onClose={() => setOptionsModal(null)}
          onToggleChoice={toggleChoice}
          onLineNoteChange={setOptionsModalLineNote}
          onConfirm={confirmOptions}
          appearance={kassaAppearanceDark ? 'dark' : 'light'}
          posChrome={kassaPosLuxury ? posChrome : null}
        />
      ) : null}

      {/* ── Plattegrond / Tafelkeuze ── */}
      {showFloorPlan && kassaFloorPlanEnabled && (
        <KassaFloorPlan
          tenant={tenant}
          planZone={pickerBrowseZone}
          seedTables={pickerTables}
          onFloorPlanTablesPersisted={onFloorPlanTablesPersisted}
          onFloorPlanTablesPersistLifecycle={onFloorPlanTablesPersistLifecycle}
          onSelectTable={(nr) => switchToTable(nr)}
          onCheckoutTable={(nr) => {
            playCheckout()
            openPaymentAfterFloorPlanSwitchRef.current = true
            switchToTable(nr)
          }}
          onClose={() => {
            openPaymentAfterFloorPlanSwitchRef.current = false
            setShowFloorPlan(false)
          }}
          tableOrders={tableOrders}
        />
      )}

      {/* Reservatie-actie: blijft tot geen PENDING/WAITLIST meer (zelfde teller als badge) */}
      {kassaReservationsNavEnabled && (pendingReservCount > 0 || onlineReservNavBlink) && !showReservations && (
        <div
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex max-w-[95vw] items-center gap-4 bg-amber-500 text-white px-8 py-5 rounded-2xl shadow-2xl cursor-pointer border-4 border-amber-700"
          onClick={() => {
            acknowledgeOnlineReservationsNav()
            setShowReservations(true)
          }}
        >
          <span className="text-4xl shrink-0" aria-hidden></span>
          <div className="min-w-0">
            <p className="font-black text-xl md:text-2xl leading-tight">
              {pendingReservCount === 1
                ? t('kassaApp.reservationsOneWaiting')
                : t('kassaApp.reservationsManyWaiting').replace(/\{count\}/g, String(pendingReservCount))}
            </p>
            <p className="text-base font-semibold opacity-95 mt-1">{t('kassaApp.tapToView')}</p>
          </div>
        </div>
      )}

      {showReservations && kassaReservationsNavEnabled && (
        <KassaReservationsView
          tenant={tenant}
          kassaTables={kassaTablesByZone.inside}
          onClose={() => setShowReservations(false)}
          onStartOrder={(tableNr) => {
            setPickerBrowseZone(FLOOR_PLAN_ZONE_INSIDE)
            doSwitchToTable(tableNr, FLOOR_PLAN_ZONE_INSIDE)
            setShowReservations(false)
          }}
        />
      )}

      {/* Tafelkiezer: gecentreerd over de kassa (niet in de rechterkolom) */}
      {showTablePicker && (
        <div
          className="kassa-table-picker-modal fixed inset-0 z-[210] flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="kassa-table-picker-title"
          data-testid="kassa-table-picker-modal"
        >
          <button
            type="button"
            className="absolute inset-0 bg-black/60 touch-manipulation"
            aria-label={t('kassaApp.closeAria')}
            onClick={() => {
              setShowTablePicker(false)
              setKassaZoneTab(null)
            }}
          />
          <div
            className={`relative z-10 flex w-full max-w-3xl max-h-[min(88vh,780px)] min-h-0 flex-col overflow-hidden rounded-2xl border shadow-2xl ${ui.tablePickerBorder} ${
              kassaPosLuxury ? kassaPlateBgClass : kassaAppearanceDark ? 'bg-[#151a21]' : 'bg-white'
            }`}
          >
            <div className={`flex shrink-0 items-center gap-3 border-b px-4 py-3 ${ui.tablePickerHeader}`}>
              <div className="min-w-0 flex-1 text-center">
                <p
                  id="kassa-table-picker-title"
                  className={`text-xs font-bold uppercase tracking-wider ${ui.tablePickerEmpty}`}
                >
                  {t('kassaApp.pickTableTitle')}
                </p>
                <p className={`mt-0.5 text-base font-bold ${ui.flyMenuText}`}>
                  {pickerBrowseZone === FLOOR_PLAN_ZONE_TERRACE
                    ? t('kassaApp.floorZoneTerrace')
                    : t('kassaApp.floorZoneInside')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  playClick()
                  setShowTablePicker(false)
                  setKassaZoneTab(null)
                }}
                className={`kassa-table-picker__close shrink-0 rounded-xl px-3 py-2 text-lg font-bold leading-none transition-colors ${ui.categoryStripHover} ${ui.flyMenuText}`}
                aria-label={t('kassaApp.closeAria')}
              >
                ×
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain touch-pan-y">
              {pickerTables.length === 0 && pickerStools.length === 0 ? (
                <div className={`p-8 text-center text-base ${ui.tablePickerEmpty}`}>
                  {t('kassaApp.noTablesYet')}
                </div>
              ) : (
                <KassaTablePickerGrid
                  zone={pickerBrowseZone}
                  tables={pickerTables}
                  stools={pickerStools}
                  tableOrders={tableOrders}
                  activeTableNumber={tableNumber}
                  activeZone={dineInFloorZone}
                  onSelectTable={(nr) => switchToTable(nr)}
                  onTransferTable={transferOpenTableOrder}
                  t={t}
                  ui={{ tablePickerEmpty: ui.tablePickerEmpty }}
                />
              )}
            </div>
            <div className={`flex shrink-0 gap-2 border-t p-3 ${ui.tablePickerFooterBar}`}>
              {tableNumber && (
                <button
                  type="button"
                  onClick={() => {
                    playClick()
                    setTableNumber('')
                    setDineInFloorZone(pickerBrowseZone)
                    setShowTablePicker(false)
                    setKassaZoneTab(null)
                  }}
                  className="kassa-table-picker__muted-action flex-1 rounded-xl bg-red-50 py-3 text-sm font-semibold text-red-600 transition-colors hover:bg-red-100"
                >
                   {t('kassaApp.clearTable')}
                </button>
              )}
              {kassaFloorPlanEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    playClick()
                    setShowTablePicker(false)
                    setShowFloorPlan(true)
                  }}
                  className={`flex items-center justify-center py-3 text-sm font-semibold ${tableNumber ? 'flex-1': 'w-full'} ${
                    kassaAppearanceDark
                      ? kassaClassicDark
                        ? `rounded-xl ${KASSA_CLASSIC_BTN_FACE}`
                        : kassaPosButtonClass(false, posChrome)
                      : 'rounded-xl bg-[#3C4D6B] text-white transition-colors hover:bg-[#2D3A52]'
                  }`}
                >
                  {t('kassaApp.floorPlan')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <KassaBtwBonModal
        open={showBtwBonModal}
        printing={btwBonPrinting}
        appearance={kassaAppearanceDark ? 'dark' : 'light'}
        onClose={() => {
          if (btwBonPrinting) return
          setShowBtwBonModal(false)
        }}
        onPrint={(customer) => {
          if (!lastOrder) return
          const printedKey = kassaPaidReceiptGuardKey(lastOrder)
          setBtwBonPrinting(true)
          void printReceipt(lastOrder, {
            vatInvoice: true,
            customerInvoice: customer,
          })
            .then((ok) => {
              if (ok === true) setBtwBonPrintedOrderKey(printedKey)
            })
            .finally(() => {
              setBtwBonPrinting(false)
              setShowBtwBonModal(false)
            })
        }}
      />

      <KassaCheckoutVatModal
        open={showCheckoutVatModal}
        dineInPct={checkoutVatRates.dineIn}
        takeawayPct={checkoutVatRates.offPremise}
        appearance={kassaAppearanceDark ? 'dark' : 'light'}
        onClose={() => setShowCheckoutVatModal(false)}
        onPickDineIn={() => {
          commitOrderType('DINE_IN')
          setShowCheckoutVatModal(false)
          openPaymentFlow()
        }}
        onPickTakeaway={() => {
          commitOrderType('TAKEAWAY')
          setShowCheckoutVatModal(false)
          openPaymentFlow()
        }}
      />

      {kassaJetonEnabled ? (
        <KassaJetonPaymentModal
          open={showJetonPaymentModal}
          totalEuros={payableTotal}
          orderLines={jetonOrderLines}
          denoms={kassaJetonDenoms}
          salePoint={kassaJetonSalePoint}
          tenantSlug={tenant}
          payBusy={payInFlight}
          quickSuccessFlow={kassaJetonQuickSuccess}
          onClose={() => {
            if (payInFlight) return
            setShowJetonPaymentModal(false)
          }}
          onSwitchSalePoint={(next) => {
            setKassaJetonSalePoint(next)
            writeKassaJetonSalePoint(tenant, next)
            if (next === 'ijs') {
              setShowJetonPaymentModal(false)
              setShowPaymentModal(true)
            }
          }}
          onPayCash={() => {
            if (payInFlight) return
            setShowJetonPaymentModal(false)
            setShowPaymentModal(true)
          }}
          onOpenCashCardPay={() => {
            setShowJetonPaymentModal(false)
            setShowPaymentModal(true)
          }}
          onConfirm={() => {
            if (payInFlightRef.current) return
            if (!lockPayInFlight()) return
            void completePayment('JETON', undefined, { preLocked: true })
          }}
        />
      ) : null}

      {/* ── Betaalmodal / split / succes ── */}
      <KassaPaymentModal
        open={showPaymentModal}
        total={payableTotal}
        options={paymentMethodOptions}
        payBusy={payInFlight}
        onOpenJeton={
          kassaJetonEnabled && kassaJetonSalePoint === 'ijs'
            ? () => {
                setShowPaymentModal(false)
                setShowJetonPaymentModal(true)
              }
            : undefined
        }
        jetonLabel={
          kassaJetonEnabled && kassaJetonSalePoint === 'ijs'
            ? t('kassaApp.jetonPayTitle')
            : undefined
        }
        onClose={() => {
          if (payInFlight) return
          setCustomerDisplayShowQr(false)
          setShowPaymentModal(false)
          setTicketDiscountOn(false)
        }}
        ticketDiscount={
          ohGreenKassa
            ? {
                active: ticketDiscountOn,
                onToggle: () => {
                  playClick()
                  setTicketDiscountOn((on) => !on)
                },
              }
            : undefined
        }
        onPay={(method) => {
          if (payInFlightRef.current) return
          if (method === 'CASH') {
            setCustomerDisplayShowQr(false)
          } else if (klantschermEnabled) {
            setCustomerDisplayShowQr(true)
          }
          if (kassaCardPayGoesToCloudTerminal(method, paymentTerminals)) {
            setTerminalPayMethod(method === 'BANCONTACT' ? 'BANCONTACT' : 'CARD')
            setShowPaymentModal(false)
            setShowTerminalPayModal(true)
            return
          }
          if (
            klantschermEnabled &&
            (method === 'CARD' || method === 'BANCONTACT')
          ) {
            setKlantschermBankPayPending({ kind: 'single', method })
            setShowPaymentModal(false)
            return
          }
          if (!lockPayInFlight()) return
          void completePayment(method, undefined, { preLocked: true })
        }}
        onOpenSplit={() => {
          if (payInFlightRef.current) return
          setSplitCash(0)
          setSplitCard(payableTotal)
          if (klantschermEnabled) setCustomerDisplayShowQr(payableTotal > 0)
          setShowSplitModal(true)
          setShowPaymentModal(false)
        }}
        appearance={kassaAppearanceDark ? 'dark': 'light'}
        cashTender={isDonerKebabLaakdalCashTenderTenant(tenant)}
      />

      <KassaTerminalPayModal
        open={showTerminalPayModal}
        tenantSlug={tenant}
        total={payableTotal}
        method={terminalPayMethod}
        terminals={paymentTerminals}
        appearance={kassaAppearanceDark ? 'dark' : 'light'}
        onSucceeded={() => {
          setShowTerminalPayModal(false)
          if (!lockPayInFlight()) return
          void completePayment(terminalPayMethod, undefined, { preLocked: true })
        }}
        onCancelBack={() => {
          setShowTerminalPayModal(false)
          setCustomerDisplayShowQr(false)
          openPaymentFlow()
        }}
      />

      <KassaKlantschermQrResultModal
        open={klantschermQrPayAlert != null}
        status={klantschermQrPayAlert}
        onClose={() => setKlantschermQrPayAlert(null)}
        appearance={kassaAppearanceDark ? 'dark' : 'light'}
      />

      <KassaKlantschermBankPayWaitModal
        open={klantschermBankPayPending != null}
        appearance={kassaAppearanceDark ? 'dark' : 'light'}
        onCancel={() => {
          const wasSplit = klantschermBankPayPending?.kind === 'split'
          setKlantschermBankPayPending(null)
          setCustomerDisplayShowQr(false)
          if (wasSplit) setShowSplitModal(true)
          else openPaymentFlow()
        }}
        onConfirm={() => {
          const pending = klantschermBankPayPending
          if (!pending || payInFlightRef.current) return
          if (!lockPayInFlight()) return
          const paidTotal =
            pending.kind === 'split' ? pending.cash + pending.card : payableTotal
          flushSync(() => {
            setKlantschermBankPayPending(null)
            setCustomerDisplayShowQr(false)
            showKlantschermThankYou(paidTotal)
          })
          if (pending.kind === 'split') {
            void completePayment('SPLIT', { cash: pending.cash, card: pending.card }, { preLocked: true })
          } else {
            void completePayment(pending.method, undefined, { preLocked: true })
          }
        }}
      />

      <KassaSplitPaymentModal
        open={showSplitModal}
        total={payableTotal}
        splitCash={splitCash}
        splitCard={splitCard}
        setSplitCash={setSplitCash}
        setSplitCard={setSplitCard}
        payBusy={payInFlight}
        onCloseBack={() => {
          if (payInFlight) return
          setCustomerDisplayShowQr(false)
          setShowSplitModal(false)
          setShowPaymentModal(true)
        }}
        onConfirm={() => {
          if (payInFlightRef.current) return
          if (
            klantschermEnabled &&
            splitCard > 0 &&
            !kassaCardPayGoesToCloudTerminal('CARD', paymentTerminals)
          ) {
            setCustomerDisplayShowQr(true)
            setKlantschermBankPayPending({
              kind: 'split',
              cash: splitCash,
              card: splitCard,
            })
            setShowSplitModal(false)
            return
          }
          if (!lockPayInFlight()) return
          void completePayment('SPLIT', { cash: splitCash, card: splitCard }, { preLocked: true })
        }}
        appearance={kassaAppearanceDark ? 'dark': 'light'}
      />

      {kassaLanPrintEnabled && !kassaThermalPrintDisabled && !lanPrintHostConfigured && !lanPrintSetupPanelOpen && (
        <button
          type="button"
          className="fixed bottom-3 left-3 z-[200] rounded-lg border border-cyan-500/30 bg-slate-900/90 px-2 py-1 text-[10px] font-semibold text-cyan-200 shadow-md hover:bg-slate-800"
          onClick={() => setLanPrintSetupPanelOpen(true)}
        >
          {t('kassaApp.lanPrintHostReopen')}
        </button>
      )}
      {kassaLanPrintEnabled && !kassaThermalPrintDisabled && lanPrintSetupPanelOpen && (
        <div
          className="fixed bottom-3 left-3 z-[200] max-w-[min(100vw-1.5rem,22rem)] rounded-xl border border-cyan-500/40 bg-slate-900/95 p-3 text-white shadow-lg"
          role="region"
          aria-label={t('kassaApp.lanPrintHostTitle')}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-bold text-cyan-200">{t('kassaApp.lanPrintHostTitle')}</p>
            <button
              type="button"
              className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold text-slate-300 hover:bg-slate-800"
              onClick={() => setLanPrintSetupPanelOpen(false)}
              aria-label={t('kassaApp.lanPrintHostClose')}
            >
              ✕
            </button>
          </div>
          <p className="mt-1 text-[11px] leading-snug text-slate-300">{t('kassaApp.lanPrintHostHint')}</p>
          <label className="mt-2 block text-[11px] font-semibold text-slate-200" htmlFor="lan-print-host">
            {t('kassaApp.lanPrintHostLabel')}
          </label>
          <input
            id="lan-print-host"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="192.168.1.50"
            value={lanPrintHostDraft}
            onChange={(e) => setLanPrintHostDraft(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-950 px-2 py-2 text-sm text-white"
          />
          <button
            type="button"
            className="mt-2 w-full rounded-lg bg-cyan-700 px-3 py-2 text-xs font-bold hover:bg-cyan-600"
            onClick={() => {
              if (!isValidLanPrintHost(lanPrintHostDraft)) {
                alert(t('kassaApp.lanPrintHostInvalid'))
                return
              }
              writeLanPrintHostForTenant(tenant, lanPrintHostDraft)
              setLanPrintHostConfigured(true)
              setLanPrintHostSavedFlash(true)
              setLanPrintSetupPanelOpen(false)
              window.setTimeout(() => setLanPrintHostSavedFlash(false), 2500)
            }}
          >
            {lanPrintHostSavedFlash ? t('kassaApp.lanPrintHostSaved') : t('kassaApp.lanPrintHostSave')}
          </button>
        </div>
      )}

      {printAgentFallbackHtml !== null && !kassaThermalPrintDisabled && (
        <div
          className="fixed inset-0 z-[220] flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="print-agent-fallback-title"
        >
          <div className={ui.printFallbackPanel}>
            <h2 id="print-agent-fallback-title" className={ui.printFallbackTitle}>
              {t('kassaApp.printAgentFallbackModalTitle')}
            </h2>
            <p className={ui.printFallbackBody}>{t('kassaApp.printAgentFallbackModalBody')}</p>
            <a
              href="https://www.vysion-kassa.com/download/print-agent-windows"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 flex w-full items-center justify-center rounded-xl bg-[#3C4D6B] px-4 py-3 text-center text-sm font-bold text-white hover:bg-[#2D3A52]"
            >
              {t('kassaApp.printAgentFallbackModalDownloadLink')}
            </a>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className={`w-full sm:w-auto ${ui.modalGhostBtn}`}
                onClick={() => setPrintAgentFallbackHtml(null)}
              >
                {t('kassaApp.printAgentFallbackModalClose')}
              </button>
              <button
                type="button"
                title={
                  isAndroidTabletPrintClient()
                    ? t('kassaApp.printAgentFallbackEmergencyPrintDisabledHint')
                    : undefined
                }
                disabled={
                  !printAgentFallbackHtml ||
                  printAgentFallbackHtml.length === 0 ||
                  isAndroidTabletPrintClient()
                }
                className={`w-full sm:w-auto ${ui.printFallbackGhost.replace(/^mt-3\s+/, '')} disabled:cursor-not-allowed disabled:opacity-50`}
                onClick={() => {
                  const h = printAgentFallbackHtml
                  setPrintAgentFallbackHtml(null)
                  if (h && h.length > 0 && !isAndroidTabletPrintClient()) printReceiptHtmlDocument(h)
                }}
              >
                {t('kassaApp.printAgentFallbackModalContinue')}
              </button>
            </div>
          </div>
        </div>
      )}

      {thermalPrintBanner && !kassaThermalPrintDisabled && (
        <div
          className="fixed inset-x-2 bottom-2 z-[400] max-h-[45vh] overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-left text-white shadow-xl sm:inset-x-6"
          role="alert"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <p
              className={`whitespace-pre-wrap text-sm leading-relaxed ${
                thermalPrintBanner.variant === 'error'? 'text-red-200': 'text-emerald-200'
              }`}
            >
              {thermalPrintBanner.message}
            </p>
            <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-start">
              <button
                type="button"
                onClick={() => setThermalPrintBanner(null)}
                className="touch-manipulation rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
              >
                Sluiten
              </button>
            </div>
          </div>
        </div>
      )}

      {lastOrder ? (
        <KassaSuccessReceiptModal
          open={showSuccessModal}
          order={lastOrder}
          tenantInfo={tenantInfo}
          locale={locale}
          onClose={closeSuccessReceiptModal}
          autoCloseAfterMs={successModalAutoCloseMs}
          showPrintButton={!kassaThermalPrintDisabled && !kassaJetonQuickSuccess}
          printDisabled={
            successReceiptPrintBusy ||
            (lastOrder.orderNumber <= 0 &&
              !lastOrder.checkoutReference &&
              !lastOrder.kassaClientUuid)
          }
          onPrint={async () => {
            const orderToPrint = lastOrder
            closeSuccessReceiptModal()
            if (!orderToPrint) return
            if (shouldNonBlockKassaPaidReceiptPrint(tenantInfo)) {
              void printReceipt(orderToPrint)
              return
            }
            try {
              setSuccessReceiptPrintBusy(true)
              await printReceipt(orderToPrint)
            } finally {
              setSuccessReceiptPrintBusy(false)
            }
          }}
        />
      ) : null}

      {/* ── ORANJE SCHERM: Nieuwe online bestelling (exact donor) ── */}
      {newOrderAlert && !demoViewOnly && (
        <div
          className="fixed inset-0 z-[200] bg-orange-500 flex flex-col items-center justify-center animate-pulse cursor-pointer"
          onClick={() => {
            // Voeg toe aan dismissed zodat polling dit order niet opnieuw toont
            if (newOrderAlert) {
              dismissedOrderIdsRef.current = [...dismissedOrderIdsRef.current, newOrderAlert.id]
            }
            newOrderAlertRef.current = null
            setNewOrderAlert(null)
            router.push(`/shop/${tenant}/admin/bestellingen`)
          }}
        >
          <div className="text-white text-center px-8">
            <div className="text-6xl mb-4"></div>
            <h1 className="text-4xl md:text-6xl font-bold mb-4">{t('kassaApp.newOrderSplashTitle')}</h1>
            <div className="text-3xl md:text-5xl font-bold mb-6">#{newOrderAlert.orderNumber}</div>
            <div className="text-2xl md:text-4xl mb-8">€{newOrderAlert.total.toFixed(2)}</div>
            <div className="text-xl opacity-80 mt-8">{t('kassaApp.newOrderSplashTap')}</div>
            <p className="text-white/60 mt-4 text-sm">{t('kassaApp.newOrderSoundNote')}</p>
          </div>
        </div>
      )}
      </div>
    </div>
  )
}

export default function KassaAdminPage(props: { params: { tenant: string } }) {
  return (
    <Suspense fallback={<KassaRegisterSuspenseFallback />}>
      <KassaAdminPageInner {...props} />
    </Suspense>
  )
}
