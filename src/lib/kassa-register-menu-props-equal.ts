import type { KassaRegisterMenuColumnProps } from '@/components/kassa/KassaRegisterMenuColumn'

const DATA_KEYS: (keyof KassaRegisterMenuColumnProps)[] = [
  'tenant',
  'kassaPlateBgClass',
  'kassaAppearanceDark',
  'kassaRecessTrayClass',
  'kassaLayout',
  'ui',
  'menuLoading',
  'selectedCategory',
  'categories',
  'kassaSxgaDenseTiles',
  'kassaIpadMenuGridCap',
  'kassa15InchLayoutChrome',
  'kassaDefaultMenuGridColsClass',
  'kassaMenuRowPx',
  'kassaMenuClassicGridCols',
  'categoryTileImageByCategoryId',
  'kassaPosLuxury',
  'kassaClassicDark',
  'ohGreenClassicFlatTiles',
  'productsInSelectedCategory',
  'cartQtyByProductId',
  'productIdsWithOptionsSet',
  'kassaQuickMenuVisible',
  'kassaQuickMenuActions',
  'printAgentSendContext',
]

/** Menu re-rendert bij data-wijziging; niet bij nieuwe callback-referenties (sidebar/numpad). */
export function kassaRegisterMenuColumnPropsEqual(
  prev: KassaRegisterMenuColumnProps,
  next: KassaRegisterMenuColumnProps,
): boolean {
  for (const key of DATA_KEYS) {
    if (prev[key] !== next[key]) return false
  }
  return true
}