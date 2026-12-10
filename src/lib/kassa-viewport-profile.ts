/** Kassa-schermprofiel: 17″ SXGA blijft apart van 15″ breedbeeld. */

export type KassaViewportProfile = 'sxga17' | 'wide15' | 'default'

export function isSxga17CssViewport(wCss: number, hCss: number): boolean {
  const lw = Math.max(wCss, hCss)
  const sh = Math.min(wCss, hCss)
  if (lw < 990 || lw > 1380 || sh < 796 || sh > 1108) return false
  const r = lw / sh
  return r >= 1.158 && r <= 1.36
}

export function isSxga17PhysicalPair(a: number, b: number): boolean {
  if (!(a > 0 && b > 0)) return false
  const lw = Math.max(a, b)
  const sh = Math.min(a, b)
  return lw >= 1248 && lw <= 1312 && sh >= 1000 && sh <= 1060 && lw / sh >= 1.18 && lw / sh <= 1.32
}

/**
 * 15″ klassiek XGA / SVGA landschap — **1024×768** (4∶3, niet 17″ SXGA).
 * Los profiel in studio; voorkomt foute SXGA-detectie via screen.* 1280×1024.
 */
export function isWide1024XgaCssViewport(wCss: number, hCss: number): boolean {
  if (!(wCss > 0 && hCss > 0) || wCss <= hCss) return false
  if (isSxga17CssViewport(wCss, hCss)) return false
  /* ≥620: kiosk/taskbar; fysiek 768px hoog blijft binnen band. */
  return wCss >= 960 && wCss <= 1100 && hCss >= 620 && hCss <= 820
}

/**
 * 15″ paneel op native 1920×1080 (apart profiel `wide15_fhd`).
 * Niet hetzelfde als 21″ `default` op dezelfde logische pixels.
 */
export function isWide15FhdCssViewport(wCss: number, hCss: number): boolean {
  if (!(wCss > 0 && hCss > 0) || wCss <= hCss) return false
  if (isSxga17CssViewport(wCss, hCss)) return false
  if (isWide1024XgaCssViewport(wCss, hCss)) return false
  const r = wCss / hCss
  return wCss >= 1780 && wCss <= 1940 && hCss >= 960 && hCss <= 1120 && r >= 1.7 && r <= 1.85
}

/**
 * 15–16″ landschap: 1366×768, 1440×900, 15″ Mac (1440×932 / 1710×1107).
 * Geen 17″ 4∶3 en geen volle 1920×1080 / 21″.
 */
export function isWide15CssViewport(wCss: number, hCss: number): boolean {
  if (!(wCss > 0 && hCss > 0) || wCss <= hCss) return false
  if (isSxga17CssViewport(wCss, hCss)) return false
  if (wCss >= 1800 && hCss >= 1000) return false
  if (wCss >= 1640 && wCss <= 1720 && hCss >= 1020 && hCss <= 1080) return false
  if (hCss < 600 || hCss > 1140) return false
  if (wCss < 980 || wCss > 1760) return false
  const r = wCss / hCss
  return r >= 1.28 && r <= 1.95
}

/** iPad als desktop-Safari — niet een MacBook (die ook MacIntel + touchpoints kan hebben). */
export function isIpadDisguisedAsMac(input: {
  platform?: string
  maxTouchPoints?: number
  pointerCoarse?: boolean
}): boolean {
  return (
    input.platform === 'MacIntel' &&
    (input.maxTouchPoints ?? 0) > 1 &&
    input.pointerCoarse === true
  )
}

/** iPad in kassa (UA of «Mac» + touch + coarse pointer) — geen iPhone/iPod. */
export function isKassaIpadClient(input: {
  userAgent: string
  platform?: string
  maxTouchPoints?: number
  pointerCoarse?: boolean
}): boolean {
  if (/\biPhone\b|\biPod\b/.test(input.userAgent)) return false
  if (/\biPad\b/.test(input.userAgent)) return true
  return isIpadDisguisedAsMac({
    platform: input.platform,
    maxTouchPoints: input.maxTouchPoints,
    pointerCoarse: input.pointerCoarse,
  })
}

export function readKassaIpadClientFromWindow(): boolean {
  if (typeof navigator === 'undefined') return false
  const pointerCoarse =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  return isKassaIpadClient({
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints,
    pointerCoarse,
  })
}

/** Standaard menu-raster (niet SXGA / wide15): iPad max 4 kolommen vanaf md; desktop 6 op xl. */
export function kassaDefaultMenuGridTailwindCols(ipadClient: boolean): string {
  return ipadClient
    ? 'gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-4'
    : 'gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6'
}

/** Klassieke tegel-kleurstriping: kolommen in het actieve menu-raster. */
export function kassaDefaultMenuClassicGridCols(input: {
  compactChrome: boolean
  ipadClient: boolean
}): number {
  if (input.compactChrome) return 5
  if (input.ipadClient) return 4
  return 6
}

export function resolveKassaViewportProfile(input: {
  cssW: number
  cssH: number
  screenW?: number
  screenH?: number
  availW?: number
  availH?: number
  matchMediaSxga?: boolean
}): KassaViewportProfile {
  const { cssW, cssH } = input
  if (isSxga17CssViewport(cssW, cssH)) return 'sxga17'
  const wide1024Panel = isWide1024XgaCssViewport(cssW, cssH)
  if (
    input.screenW != null &&
    input.screenH != null &&
    isSxga17PhysicalPair(input.screenW, input.screenH) &&
    !wide1024Panel
  ) {
    return 'sxga17'
  }
  if (
    input.availW != null &&
    input.availH != null &&
    isSxga17PhysicalPair(input.availW, input.availH) &&
    !wide1024Panel
  ) {
    return 'sxga17'
  }
  if (input.matchMediaSxga && !wide1024Panel) return 'sxga17'

  if (cssW > cssH && cssW >= 860 && cssH >= 620) {
    const inSizeBand = cssW >= 980 && cssW <= 1400 && cssH >= 796 && cssH <= 1090
    if (inSizeBand) {
      const r = cssW / cssH
      if (r >= 1.2 && r <= 1.36) return 'sxga17'
    }
  }

  if (wide1024Panel) return 'wide15'
  if (isWide15CssViewport(cssW, cssH)) return 'wide15'
  return 'default'
}

export function readKassaViewportProfileFromWindow(): KassaViewportProfile {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'default'

  const ua = navigator.userAgent
  if (/\biPhone\b|\biPod\b/.test(ua)) return 'default'
  if (
    isIpadDisguisedAsMac({
      platform: navigator.platform,
      maxTouchPoints: navigator.maxTouchPoints,
      pointerCoarse:
        typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches,
    })
  ) {
    return 'default'
  }

  const vv = window.visualViewport
  const wSrc = vv?.width != null && vv.width > 0 ? vv.width : window.innerWidth
  const hSrc = vv?.height != null && vv.height > 0 ? vv.height : window.innerHeight
  const cssW = Math.max(1, Math.floor(wSrc))
  const cssH = Math.max(1, Math.floor(hSrc))

  const scr = window.screen
  const matchMediaSxga =
    typeof window.matchMedia === 'function' &&
    window.matchMedia(
      '(min-width: 1000px) and (max-width: 1420px) and (min-height: 785px) and (max-height: 1100px) and (min-aspect-ratio: 1215/1000) and (max-aspect-ratio: 1395/1000)',
    ).matches

  return resolveKassaViewportProfile({
    cssW,
    cssH,
    screenW: scr?.width,
    screenH: scr?.height,
    availW: scr?.availWidth,
    availH: scr?.availHeight,
    matchMediaSxga,
  })
}

export function kassaMenuGridColumnCountWide15(vpWcss: number): number {
  if (!Number.isFinite(vpWcss) || vpWcss <= 0) return 2
  if (vpWcss >= 1280) return 4
  if (vpWcss >= 1024) return 4
  if (vpWcss >= 768) return 4
  if (vpWcss >= 640) return 3
  return 2
}
