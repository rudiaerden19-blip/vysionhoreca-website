import {
  kitchenKdsUiMapsFromOrders,
  parseKitchenKdsState,
} from '@/lib/kitchen-kds-state'

describe('kitchen-kds-state', () => {
  it('parseKitchenKdsState normaliseert vinkjes en started', () => {
    expect(parseKitchenKdsState(null)).toEqual({ started: false, madeLineKeys: [] })
    expect(
      parseKitchenKdsState({ started: true, madeLineKeys: ['i:0', 'bogus', 1] }),
    ).toEqual({ started: true, madeLineKeys: ['i:0'] })
  })

  it('kitchenKdsUiMapsFromOrders bouwt maps uit orders', () => {
    const { madeByOrder, startedOrderIds } = kitchenKdsUiMapsFromOrders([
      { id: 'a', kitchen_kds_state: { started: true, madeLineKeys: ['i:1'] } },
      { id: 'b', kitchen_kds_state: { started: false, madeLineKeys: ['i:0'] } },
    ])
    expect(startedOrderIds.has('a')).toBe(true)
    expect(startedOrderIds.has('b')).toBe(false)
    expect(madeByOrder.a).toEqual(['i:1'])
    expect(madeByOrder.b).toEqual(['i:0'])
  })
})