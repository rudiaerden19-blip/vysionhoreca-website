import {
  kassaOhGreenDualKassaTableSyncEnabled,
  kassaOhGreenMirrorSyncEnabled,
  OH_GREEN_MIRROR_PULL_EVENT,
  dispatchOhGreenMirrorPull,
} from '@/lib/kassa-oh-green-multi-sync'

describe('kassa-oh-green-multi-sync', () => {
  it('mirror-sync uit — Oh Green gebruikt standaard adminDb/realtime', () => {
    expect(kassaOhGreenMirrorSyncEnabled('oh-green')).toBe(false)
    expect(kassaOhGreenMirrorSyncEnabled('ohgreen')).toBe(false)
    expect(kassaOhGreenMirrorSyncEnabled('demo-frituur')).toBe(false)
    expect(kassaOhGreenMirrorSyncEnabled('blonkys')).toBe(false)
  })

  it('dual-kassa table sync alleen Oh Green', () => {
    expect(kassaOhGreenDualKassaTableSyncEnabled('ohgreen')).toBe(true)
    expect(kassaOhGreenDualKassaTableSyncEnabled('blonkys')).toBe(false)
  })

  it('dispatchOhGreenMirrorPull vuurt pull-event', () => {
    const handler = jest.fn()
    window.addEventListener(OH_GREEN_MIRROR_PULL_EVENT, handler)
    dispatchOhGreenMirrorPull('oh-green')
    expect(handler).toHaveBeenCalled()
    window.removeEventListener(OH_GREEN_MIRROR_PULL_EVENT, handler)
  })
})
