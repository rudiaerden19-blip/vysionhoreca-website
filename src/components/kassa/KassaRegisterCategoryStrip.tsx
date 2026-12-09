'use client'

import { memo } from 'react'
import type { MenuCategory } from '@/lib/admin-api'
import { useLanguage } from '@/i18n'
import {
  KASSA_CATEGORY_STRIP_SCROLL_END_CLASS,
  KASSA_CLASSIC_BTN_FACE,
  KASSA_CLASSIC_BTN_FACE_ON,
} from '@/lib/kassa-page-chrome'
import {
  KASSA_LIGHT_BTN_FACE_ON,
  KASSA_LIGHT_MENU_TILE_BORDER,
  KASSA_LIGHT_MENU_TILE_BORDER_CLASS,
} from '@/lib/kassa-layout-chrome'
import type { KassaRegisterUiTheme } from '@/lib/kassa-register-ui-theme'
import {
  blonkysSpeelsCategoryStripButtonClass,
} from '@/lib/blonkys-flat-kassa-buttons'
import {
  kassaPosButtonClass,
  kassaSpeelsCategoryStripButtonClass,
} from '@/lib/kassa-pos-surface'

export type KassaRegisterCategoryStripProps = {
  categories: MenuCategory[]
  selectedCategory: MenuCategory | null
  categoryStripBarRef: React.Ref<HTMLDivElement>
  categoryStripRef: React.Ref<HTMLDivElement>
  ui: KassaRegisterUiTheme
  kassaAppearanceDark: boolean
  kassaCompactChrome: boolean
  kassaPosLuxury: boolean
  posChrome: ReturnType<typeof import('@/lib/kassa-layout-chrome').kassaLayoutPosChrome>
  blonkysFlatButtons: boolean
  kassaClassicDark: boolean
  onCategoryClear: () => void
  onCategorySelect: (cat: MenuCategory) => void
}

export const KassaRegisterCategoryStrip = memo(function KassaRegisterCategoryStrip({
  categories,
  selectedCategory,
  categoryStripBarRef,
  categoryStripRef,
  ui,
  kassaAppearanceDark,
  kassaCompactChrome,
  kassaPosLuxury,
  posChrome,
  blonkysFlatButtons,
  kassaClassicDark,
  onCategoryClear,
  onCategorySelect,
}: KassaRegisterCategoryStripProps) {
  const { t } = useLanguage()
  if (!selectedCategory || categories.length === 0) return null

  return (
    <div
      ref={categoryStripBarRef}
      data-testid="kassa-category-strip-bar"
      className={`box-border flex w-full max-w-none shrink-0 items-stretch border-b ${ui.categoryStripBorder} ${ui.categoryStripBg} ${
        kassaAppearanceDark ? 'pl-2 pr-1' : 'pr-1'
      }`}
    >
      <button
        type="button"
        onClick={onCategoryClear}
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
        ref={categoryStripRef}
        data-testid="kassa-category-strip"
        role="tablist"
        aria-label={t('kassaApp.categories')}
        className="min-w-0 flex-1 touch-pan-x overflow-x-auto overflow-y-hidden overscroll-x-contain scroll-pe-4 [-webkit-overflow-scrolling:touch]"
      >
        <div
          className={`flex w-max min-w-full select-none ${
            kassaCompactChrome ? 'gap-2 px-2 py-2' : 'gap-1.5 px-1.5 py-1.5'
          }`}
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
                onClick={() => onCategorySelect(cat)}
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
          <div className={KASSA_CATEGORY_STRIP_SCROLL_END_CLASS} aria-hidden />
        </div>
      </div>
    </div>
  )
})