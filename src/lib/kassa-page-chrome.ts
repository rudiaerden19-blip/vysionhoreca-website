import { playAddToCart, playClick, playRemove, playCheckout } from '@/lib/sounds'
import {
  KASSA_LIGHT_BTN_FACE,
  KASSA_LIGHT_REMOVE_BTN_FACE,
} from '@/lib/kassa-layout-chrome'
import {
  readKassaIpadClientFromWindow,
  readKassaViewportProfileFromWindow,
} from '@/lib/kassa-viewport-profile'
import { resolveKassaLayoutPreviewChrome } from '@/lib/kassa-layout-preview'
import { readKassaViewportProfileIdFromWindow } from '@/lib/kassa-viewport-profile-id'
import type { KassaViewportProfileId } from '@/lib/kassa-viewport-profile-id'
import type { KassaChromeDensity } from '@/lib/kassa-chrome-from-profile'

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
/** Ruimte na laatste chip zodat volledige labelnaam zichtbaar is bij scroll tot rechts. */
const KASSA_CATEGORY_STRIP_SCROLL_END_CLASS = 'min-w-8 shrink-0 sm:min-w-10'
/** Horizontale categoriebalk: ruimere slop + scroll-as detectie (17″/21″/iPad). */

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


export {
  scheduleKassaTapSound,
  scheduleAddToCartSound,
  kassaMenuGridColumnCountSxgaViewport,
  shouldApplyKassaCompactSquareMonitorTileCap,
  shouldApplyKassaWide15Chrome,
  readKassaViewportChromeProfileFromWindow,
  applyKassaMenuSquareMonitorTileRowCap,
  kassaFloorZoneButtonTouchClass,
  kassaOrderTypeButtonTouchClass,
  kassaFooterActionTouchMinHClass,
  KASSA_SIDEBAR_FOOTER_LEFT_COL_WIDE15,
  KASSA_SIDEBAR_FOOTER_LEFT_COL_WIDE1024,
  KASSA_WIDE15_FOOTER_TOTAL_ROW_MIN_H,
  KASSA_WIDE1024_FOOTER_TOTAL_ROW_MIN_H,
  KASSA_WIDE1024_SIDEBAR_BTN_TOUCH,
  KASSA_WIDE1024_FOOTER_BTN_TOUCH,
  KASSA_WIDE1024_SIDEBAR_PAIR_BTN_MIN_H,
  KASSA_NUMPAD_KEYS,
  KASSA_TILE_TAP_SLOP_PX,
  KASSA_CATEGORY_STRIP_LAYOUT_RESERVE_PX_FALLBACK,
  KASSA_CATEGORY_STRIP_SCROLL_END_CLASS,
  KASSA_HEADER_HIDE_CUSTOMER_DISPLAY_AND_SOUND,
  KASSA_HEADER_QUICK_LINK_BTN,
  KASSA_HEADER_QUICK_LINK_LABEL,
  KASSA_LIGHT_HEADER_QUICK_LINK_BTN,
  KASSA_CLASSIC_BTN_FACE,
  KASSA_CLASSIC_BTN_FACE_ON,
  KASSA_CLASSIC_HEADER_QUICK_LINK_BTN,
  KASSA_CLASSIC_TILE_NAME,
  KASSA_CLASSIC_TILE_NAME_SXGA,
  KASSA_CLASSIC_TILE_PRICE,
  KASSA_CLASSIC_TILE_PRICE_SXGA,
  KASSA_CLASSIC_ACTION_BTN_FACE,
  KASSA_CLASSIC_ACTION_BTN_FACE_ON,
  KASSA_TERRACE_BTN_FACE,
  KASSA_TERRACE_BTN_FACE_ON,
  KASSA_REMOVE_BTN_FACE,
  KASSA_SIDEBAR_PAIR_BTN_MIN_H,
}
