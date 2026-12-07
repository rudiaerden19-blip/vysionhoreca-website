/**
 * Studio + runtime: wijzig profiel X → geen effect op tokens van profiel Y.
 * Klanten op 17″/21″/iPad mogen niet meeschuiven bij tunen 15″ wide15.
 */
import {
  KASSA_VIEWPORT_PROFILE_IDS,
  type KassaViewportProfileId,
} from '@/lib/kassa-viewport-profile-id'
import { getKassaViewportChromeTokens } from '@/lib/kassa-viewport-chrome-tokens'
import { mergeKassaViewportProfileSettings } from '@/lib/kassa-viewport-profile-settings'
import { resolveKassaChromeTokensForProfile } from '@/lib/kassa-viewport-profile-settings-client'

const STUDIO_PATCH = {
  sidebarWidthPx: 277,
  menuClassicGridCols: 5,
  menuTileHeightBoost: 1.22,
  menuGridGapPx: 20,
  menuVisibleRows: 4,
} as const

function defaultSidebar(id: KassaViewportProfileId): number {
  return getKassaViewportChromeTokens(id).sidebarWidthPx
}

describe('kassa viewport profile isolation (studio)', () => {
  it('elk platformprofiel heeft eigen default sidebar', () => {
    const widths = KASSA_VIEWPORT_PROFILE_IDS.map((id) => defaultSidebar(id))
    expect(new Set(widths).size).toBe(KASSA_VIEWPORT_PROFILE_IDS.length)
  })

  for (const tuned of KASSA_VIEWPORT_PROFILE_IDS) {
    it(`map-patch alleen op ${tuned} raakt geen ander profiel`, () => {
      const map = { [tuned]: { ...STUDIO_PATCH } }
      for (const id of KASSA_VIEWPORT_PROFILE_IDS) {
        const t = resolveKassaChromeTokensForProfile(id, map)
        if (id === tuned) {
          expect(t.sidebarWidthPx).toBe(STUDIO_PATCH.sidebarWidthPx)
          expect(t.menuClassicGridCols).toBe(STUDIO_PATCH.menuClassicGridCols)
          expect(t.profile).toBe(tuned)
        } else {
          expect(t.sidebarWidthPx).toBe(defaultSidebar(id))
          expect(t.menuClassicGridCols).toBe(
            getKassaViewportChromeTokens(id).menuClassicGridCols,
          )
          expect(t.profile).toBe(id)
        }
      }
    })
  }

  it('mergeKassaViewportProfileSettings blijft per profileId', () => {
    const merged15 = mergeKassaViewportProfileSettings('wide15', { sidebarWidthPx: 288 })
    const mergedSxga = mergeKassaViewportProfileSettings('sxga', {})
    expect(merged15.sidebarWidthPx).toBe(288)
    expect(mergedSxga.sidebarWidthPx).toBe(defaultSidebar('sxga'))
    expect(mergedSxga.sidebarWidthPx).not.toBe(merged15.sidebarWidthPx)
  })

  it('wide15 en wide1024 zijn aparte defaults (beide 15″-klasse)', () => {
    const w15 = getKassaViewportChromeTokens('wide15')
    const w1024 = getKassaViewportChromeTokens('wide1024')
    expect(w15.sidebarWidthPx).not.toBe(w1024.sidebarWidthPx)
    expect(w15.menuClassicGridCols).not.toBe(w1024.menuClassicGridCols)
  })
})