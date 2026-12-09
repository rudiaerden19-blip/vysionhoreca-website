import {
  ohGreenMirrorPendingWriteSlotKeys,
  ohGreenMirrorShouldResetCartAfterPull,
} from '@/lib/kassa-oh-green-mirror-apply'

describe('kassa-oh-green-mirror-apply', () => {
  it('pending writes komen alleen van timers/inflight, niet van pendingCommitted', () => {
    const pending = ohGreenMirrorPendingWriteSlotKeys(
      { 'inside:1': 1 },
      new Set(['inside:2']),
      new Set(),
    )
    expect(pending.has('inside:1')).toBe(true)
    expect(pending.has('inside:2')).toBe(true)
    expect(pending.has('inside:3')).toBe(false)
  })

  it('cart reset na pull behalve tijdens open write', () => {
    expect(ohGreenMirrorShouldResetCartAfterPull('inside:1', new Set())).toBe(true)
    expect(ohGreenMirrorShouldResetCartAfterPull('inside:1', new Set(['inside:1']))).toBe(
      false,
    )
    expect(ohGreenMirrorShouldResetCartAfterPull(null, new Set())).toBe(false)
  })
})