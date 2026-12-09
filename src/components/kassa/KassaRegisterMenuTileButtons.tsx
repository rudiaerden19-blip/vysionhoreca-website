'use client'

import { memo } from 'react'
import { useLanguage } from '@/i18n'
import { kassaProductImageRetryOnError } from '@/lib/kassa-img-retry'
import {
  kassaClassicMenuTileInteractionClass,
  kassaClassicTileBlueClass,
} from '@/lib/kassa-classic-tiles'
import {
  KASSA_LIGHT_MENU_TILE_BORDER,
  KASSA_LIGHT_MENU_TILE_BORDER_CLASS,
} from '@/lib/kassa-layout-chrome'
import {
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
} from '@/lib/kassa-pos-surface'
import type { MenuCategory, MenuProduct } from '@/lib/admin-api'
import {
  KASSA_CLASSIC_TILE_NAME,
  KASSA_CLASSIC_TILE_NAME_SXGA,
  KASSA_CLASSIC_TILE_PRICE,
  KASSA_CLASSIC_TILE_PRICE_SXGA,
} from '@/lib/kassa-page-chrome'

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

export const KassaCategoryTileButton = memo(function KassaCategoryTileButton({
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

export const KassaProductTileButton = memo(function KassaProductTileButton({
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

