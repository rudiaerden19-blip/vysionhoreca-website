/**
 * Platform-profielen — één ID per schermklasse (superadmin studio + tokens).
 * Wijzigingen aan één ID raken nooit een ander ID.
 */

import type { KassaLayoutLabFrame } from '@/lib/kassa-layout-preview'
import {
  KASSA_LAYOUT_LAB_FRAMES,
  isKassaLayoutPreviewSearchParams,
  resolveKassaLayoutPreviewChrome,
  resolveKassaLayoutPreviewViewportPixels,
} from '@/lib/kassa-layout-preview'
import {
  mergedKassaPosSearchParams,
  persistKassaViewportProfileContext,
  pinKassaDeviceViewportProfileFromUrl,
  readPinnedKassaDeviceViewportProfileId,
  stickyKassaViewportProfileId,
} from '@/lib/kassa-viewport-profile-context'
import {
  isSxga17CssViewport,
  isWide1024XgaCssViewport,
  isWide15CssViewport,
  isWide15FhdCssViewport,
  readKassaIpadClientFromWindow,
  readKassaViewportProfileFromWindow,
} from '@/lib/kassa-viewport-profile'

function readKassaCssViewportSize(): { cssW: number; cssH: number } {
  const vv = typeof window !== 'undefined' ? window.visualViewport : undefined
  const wSrc = vv?.width != null && vv.width > 0 ? vv.width : window.innerWidth
  const hSrc = vv?.height != null && vv.height > 0 ? vv.height : window.innerHeight
  return {
    cssW: Math.max(1, Math.floor(wSrc)),
    cssH: Math.max(1, Math.floor(hSrc)),
  }
}

/** Voorkomt dat een oude sessie-pin 21″ op SXGA-hardware forceert. */
function pinnedViewportProfileMatchesDevice(
  profileId: KassaViewportProfileId,
  cssW: number,
  cssH: number,
): boolean {
  switch (profileId) {
    case 'wide15_fhd':
      return isWide15FhdCssViewport(cssW, cssH)
    case 'default':
      /** 15″ FHD: oude `default`-pin mag wide15_fhd-auto niet meer blokkeren; 21″ alleen via ?kvp=default. */
      return !isWide15FhdCssViewport(cssW, cssH)
    case 'wide1024':
      return isWide1024XgaCssViewport(cssW, cssH)
    case 'wide15':
      return isWide15CssViewport(cssW, cssH)
    case 'sxga':
      return isSxga17CssViewport(cssW, cssH)
    default:
      return true
  }
}

export const KASSA_VIEWPORT_PROFILE_IDS = [
  'wide15',
  'wide1024',
  'wide15_fhd',
  'sxga',
  'default',
  'ipad_129',
  'ipad_10',
] as const

export type KassaViewportProfileId = (typeof KASSA_VIEWPORT_PROFILE_IDS)[number]

export const KASSA_PLATFORM_TENANT_SLUG = '_platform'

export type KassaViewportProfileMeta = {
  id: KassaViewportProfileId
  labelNl: string
  /** Layout-lab frame id */
  labFrameId: string
}

export const KASSA_VIEWPORT_PROFILE_REGISTRY: Record<
  KassaViewportProfileId,
  KassaViewportProfileMeta
> = {
  wide15: { id: 'wide15', labelNl: '15 inch breedbeeld (1366×768)', labFrameId: '15' },
  wide1024: { id: 'wide1024', labelNl: '15 inch XGA (1024×768)', labFrameId: '15-xga' },
  wide15_fhd: {
    id: 'wide15_fhd',
    labelNl: '15 inch Full HD (1920×1080)',
    labFrameId: '15-fhd',
  },
  sxga: { id: 'sxga', labelNl: '17 inch vierkant (SXGA)', labFrameId: '17' },
  default: { id: 'default', labelNl: '21 inch Full HD', labFrameId: '21' },
  ipad_129: { id: 'ipad_129', labelNl: 'iPad 12,9 inch', labFrameId: 'ipad-pro-13' },
  ipad_10: { id: 'ipad_10', labelNl: 'iPad 10 inch', labFrameId: 'ipad-10' },
}

export function kassaLabFrameForProfileId(
  profileId: KassaViewportProfileId,
): KassaLayoutLabFrame | undefined {
  const labId = KASSA_VIEWPORT_PROFILE_REGISTRY[profileId]?.labFrameId
  return KASSA_LAYOUT_LAB_FRAMES.find((f) => f.id === labId)
}

export function isKassaViewportProfileId(raw: string | null | undefined): raw is KassaViewportProfileId {
  if (!raw) return false
  return (KASSA_VIEWPORT_PROFILE_IDS as readonly string[]).includes(raw.trim())
}

function readKassaChromeFlagsForProfileId(): {
  wide15: boolean
  sxgaDense: boolean
  ipadClient: boolean
} {
  if (typeof window !== 'undefined') {
    const preview = resolveKassaLayoutPreviewChrome(mergedKassaPosSearchParams())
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

/** iPad landschap: logische viewport → ipad-profiel (anders desktop-profielen). */
export function resolveKassaViewportProfileIdFromWindow(input: {
  wide15: boolean
  sxgaDense: boolean
  ipadClient: boolean
  cssW: number
  cssH: number
  forcedProfileId?: KassaViewportProfileId | null
}): KassaViewportProfileId {
  if (input.forcedProfileId) return input.forcedProfileId
  if (input.ipadClient) {
    const w = Math.max(input.cssW, input.cssH)
    const h = Math.min(input.cssW, input.cssH)
    /* 12.9″ Pro-klasse (lab ~1366×1024); alle andere iPads → ipad_10 chrome. */
    if (w >= 1300 && h >= 980) return 'ipad_129'
    return 'ipad_10'
  }
  if (isWide1024XgaCssViewport(input.cssW, input.cssH)) return 'wide1024'
  if (input.wide15) return 'wide15'
  if (input.sxgaDense) return 'sxga'
  if (isWide15FhdCssViewport(input.cssW, input.cssH)) return 'wide15_fhd'
  return 'default'
}

export function readKassaViewportProfileIdFromWindow(): KassaViewportProfileId {
  if (typeof window === 'undefined') return 'default'
  try {
    const sp = new URLSearchParams(window.location.search)
    const merged = mergedKassaPosSearchParams()

    const { cssW, cssH } = readKassaCssViewportSize()

    const urlKvp = sp.get('kvp')
    if (isKassaViewportProfileId(urlKvp)) {
      pinKassaDeviceViewportProfileFromUrl(urlKvp)
      persistKassaViewportProfileContext(urlKvp, merged)
      return urlKvp
    }

    const labPreviewEarly =
      isKassaLayoutPreviewSearchParams(sp) || isKassaLayoutPreviewSearchParams(merged)
    const mergedKvp = merged.get('kvp')
    if (labPreviewEarly && isKassaViewportProfileId(mergedKvp)) {
      persistKassaViewportProfileContext(mergedKvp, merged)
      return mergedKvp
    }

    const pinnedKvp = readPinnedKassaDeviceViewportProfileId()
    if (pinnedKvp && pinnedViewportProfileMatchesDevice(pinnedKvp, cssW, cssH)) {
      persistKassaViewportProfileContext(pinnedKvp, merged)
      return pinnedKvp
    }

    const previewChrome =
      resolveKassaLayoutPreviewChrome(merged) ?? resolveKassaLayoutPreviewChrome(sp)
    if (previewChrome?.sxgaDense) {
      persistKassaViewportProfileContext('sxga', merged)
      return 'sxga'
    }
    if (previewChrome?.wide15) {
      persistKassaViewportProfileContext('wide15', merged)
      return 'wide15'
    }

    const labDims =
      resolveKassaLayoutPreviewViewportPixels(merged) ??
      resolveKassaLayoutPreviewViewportPixels(sp)
    if (labDims && isSxga17CssViewport(labDims.w, labDims.h)) {
      persistKassaViewportProfileContext('sxga', merged)
      return 'sxga'
    }

    const labPreview = labPreviewEarly
    const sticky = stickyKassaViewportProfileId()
    if (sticky && labPreview) return sticky

    const flags = readKassaChromeFlagsForProfileId()
    const resolved = resolveKassaViewportProfileIdFromWindow({
      ...flags,
      cssW,
      cssH,
    })
    persistKassaViewportProfileContext(resolved, merged)
    return resolved
  } catch {
    return 'default'
  }
}

/** 15″ landschap-profielen — los van 17″/iPad (FHD = wide15_fhd). */
export function isKassa15InchViewportProfileId(profileId: KassaViewportProfileId): boolean {
  return profileId === 'wide15' || profileId === 'wide1024' || profileId === 'wide15_fhd'
}

export function readKassa15InchViewportFromDocument(): boolean {
  if (typeof document === 'undefined') return false
  const id = document.querySelector('[data-kassa-profile-id]')?.getAttribute('data-kassa-profile-id')
  return id === 'wide15' || id === 'wide1024' || id === 'wide15_fhd'
}

/** Alleen 15″ XGA 1024×768 (`wide1024`) — layout/OSK-taken die wide15 niet mogen raken. */
export function readKassaWide1024ViewportFromDocument(): boolean {
  if (typeof document === 'undefined') return false
  return (
    document.querySelector('[data-kassa-profile-id]')?.getAttribute('data-kassa-profile-id') ===
    'wide1024'
  )
}
