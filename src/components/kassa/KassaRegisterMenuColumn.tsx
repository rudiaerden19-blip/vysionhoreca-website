'use client'

import Link from 'next/link'
import { memo, type PointerEvent as ReactPointerEvent } from 'react'
import type { MenuCategory, MenuProduct } from '@/lib/admin-api'
import { useLanguage } from '@/i18n'
import { playClick } from '@/lib/sounds'
import { openCashDrawer, type VysionPrintAgentSendContext } from '@/lib/vysion-print-agent-client'
import { prefetchKassaNameTabs } from '@/lib/kassa-name-tabs-cache'
import type { KassaRegisterUiTheme } from '@/lib/kassa-register-ui-theme'
import type { KassaUiLayoutId } from '@/lib/kassa-ui-layout'
import { kassaLayoutMenuScrollFlatBgClass } from '@/lib/kassa-layout-chrome'
import { KASSA_POS_BTN_SHAPE, KASSA_POS_RULE_BLACK } from '@/lib/kassa-pos-surface'
import {
  KassaCategoryTileButton,
  KassaProductTileButton,
} from '@/components/kassa/KassaRegisterMenuTileButtons'
import { kassaRegisterMenuColumnPropsEqual } from '@/lib/kassa-register-menu-props-equal'

/** Parent levert concrete union uit `kassaQuickMenuActions`; breed genoeg voor beide kanten. */
export type KassaQuickMenuAction = {
  key: string
  labelKey: string
  kind: string
  href?: string
  clockAction?: 'in' | 'out'
  submenuId?: string
  requireStaffClock?: boolean
}

export type KassaRegisterMenuColumnProps = {
  tenant: string
  kassaPlateBgClass: string
  kassaAppearanceDark: boolean
  kassaRecessTrayClass: string
  kassaLayout: KassaUiLayoutId
  kassaMenuScrollRef: React.Ref<HTMLDivElement>
  ui: KassaRegisterUiTheme
  menuLoading: boolean
  selectedCategory: MenuCategory | null
  categories: MenuCategory[]
  kassaSxgaDenseTiles: boolean
  kassaIpadMenuGridCap: boolean
  handleCategoryGridPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void
  handleCategoryGridPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => void
  handleCategoryGridPointerCancel: (e: ReactPointerEvent<HTMLDivElement>) => void
  handleCategoryGridClick: React.MouseEventHandler<HTMLDivElement>
  kassa15InchLayoutChrome: boolean
  kassaDefaultMenuGridColsClass: string
  kassaMenuRowPx: number
  kassaMenuClassicGridCols: number
  kassaCategoryGridRef: React.Ref<HTMLDivElement>
  categoryTileImageByCategoryId: Map<string, { url: string }>
  kassaPosLuxury: boolean
  kassaClassicDark: boolean
  ohGreenClassicFlatTiles: boolean
  productsInSelectedCategory: MenuProduct[]
  kassaProductGridRef: React.Ref<HTMLDivElement>
  handleProductGridPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void
  handleProductGridPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => void
  handleProductGridPointerCancel: (e: ReactPointerEvent<HTMLDivElement>) => void
  handleProductGridClick: React.MouseEventHandler<HTMLDivElement>
  cartQtyByProductId: Map<string, number>
  productIdsWithOptionsSet: Set<string | number>
  kassaQuickMenuVisible: boolean
  kassaQuickMenuActions: ReadonlyArray<KassaQuickMenuAction>
  isKassaQuickMenuActionEnabled: (action: KassaQuickMenuAction) => boolean
  kassaQuickMenuPanelBtnClass: (enabled: boolean) => string
  openStaffClockModal: (action?: 'in' | 'out') => void
  setShowNameAccountModal: (open: boolean) => void
  printAgentSendContext: VysionPrintAgentSendContext
}

function KassaRegisterMenuColumnInner(props: KassaRegisterMenuColumnProps) {
  const { t } = useLanguage()
  const {
    tenant,
    kassaPlateBgClass,
    kassaAppearanceDark,
    kassaRecessTrayClass,
    kassaLayout,
    kassaMenuScrollRef,
    ui,
    menuLoading,
    selectedCategory,
    categories,
    kassaSxgaDenseTiles,
    kassaIpadMenuGridCap,
    handleCategoryGridPointerDown,
    handleCategoryGridPointerUp,
    handleCategoryGridPointerCancel,
    handleCategoryGridClick,
    kassa15InchLayoutChrome,
    kassaDefaultMenuGridColsClass,
    kassaMenuRowPx,
    kassaMenuClassicGridCols,
    kassaCategoryGridRef,
    categoryTileImageByCategoryId,
    kassaPosLuxury,
    kassaClassicDark,
    ohGreenClassicFlatTiles,
    productsInSelectedCategory,
    kassaProductGridRef,
    handleProductGridPointerDown,
    handleProductGridPointerUp,
    handleProductGridPointerCancel,
    handleProductGridClick,
    cartQtyByProductId,
    productIdsWithOptionsSet,
    kassaQuickMenuVisible,
    kassaQuickMenuActions,
    isKassaQuickMenuActionEnabled,
    kassaQuickMenuPanelBtnClass,
    openStaffClockModal,
    setShowNameAccountModal,
    printAgentSendContext,
  } = props

  return (
<div
  className={`relative flex min-h-0 flex-1 flex-col overflow-hidden ${kassaPlateBgClass}`}
>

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

  )
}

export const KassaRegisterMenuColumn = memo(
  KassaRegisterMenuColumnInner,
  kassaRegisterMenuColumnPropsEqual,
)
