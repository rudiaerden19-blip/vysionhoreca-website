import {
  applyProfileSettingsToChromeTokens,
  reconcileWide15FhdStudioPatch,
} from '@/lib/kassa-viewport-profile-settings'
import {
  KASSA_SIDEBAR_WIDTH_WIDE15_FHD_PX,
  KASSA_SIDEBAR_WIDTH_WIDE15_PX,
  getKassaViewportChromeTokens,
} from '@/lib/kassa-viewport-chrome-tokens'

describe('kassa-viewport-profile-settings', () => {
  it('override raakt alleen het gekozen profiel', () => {
    const wide = applyProfileSettingsToChromeTokens('wide15', { sidebarWidthPx: 280 })
    const def = getKassaViewportChromeTokens('default')
    expect(wide.sidebarWidthPx).toBe(280)
    expect(def.sidebarWidthPx).not.toBe(280)
    expect(getKassaViewportChromeTokens('wide15').sidebarWidthPx).toBe(KASSA_SIDEBAR_WIDTH_WIDE15_PX)
  })

  it('tegel-boost per profiel', () => {
    const t = applyProfileSettingsToChromeTokens('sxga', { menuTileHeightBoost: 1.2 })
    expect(t.profile).toBe('sxga')
    expect(t.menuTileHeightBoost).toBe(1.2)
    expect(getKassaViewportChromeTokens('wide15').menuTileHeightBoost).toBe(1.06)
  })

  it('wide15_fhd: oude studio-392/5/1.05 volgt code-defaults (420/6/1)', () => {
    const t = applyProfileSettingsToChromeTokens('wide15_fhd', {
      sidebarWidthPx: 392,
      menuClassicGridCols: 5,
      menuTileHeightBoost: 1.05,
    })
    expect(t.sidebarWidthPx).toBe(KASSA_SIDEBAR_WIDTH_WIDE15_FHD_PX)
    expect(t.menuClassicGridCols).toBe(6)
    expect(t.menuTileHeightBoost).toBe(1)
    expect(reconcileWide15FhdStudioPatch('wide15', { sidebarWidthPx: 392 })).toEqual({
      sidebarWidthPx: 392,
    })
  })
})
