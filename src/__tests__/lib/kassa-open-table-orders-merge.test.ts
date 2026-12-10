import {
  filterServerOpenTableSlotsAwaitingDbClear,
  isTableSlotOpenOrderSyncSuppressed,
  mergeOpenTableOrdersServerWithPendingLocal,
} from '@/lib/kassa-open-table-orders-merge'
import type { KassaCartItem } from '@/lib/kassa-cart-types'

const item = {
  cartKey: 'a',
  product: { id: '1', name: 'x', price: 1 },
  quantity: 1,
  choices: [],
} as unknown as KassaCartItem

describe('kassa-open-table-orders-merge', () => {
  it('suppress blokkeert server-mand na afrekenen tot ack', () => {
    expect(isTableSlotOpenOrderSyncSuppressed('inside:5', { 'inside:5': 2 }, { 'inside:5': 1 })).toBe(true)
    expect(isTableSlotOpenOrderSyncSuppressed('inside:5', { 'inside:5': 2 }, { 'inside:5': 2 })).toBe(false)
  })

  it('filter verwijdert onderdrukte slots uit server snapshot', () => {
    const filtered = filterServerOpenTableSlotsAwaitingDbClear(
      { 'inside:5': [item], 'inside:7': [item] },
      { 'inside:5': 3 },
      {},
    )
    expect(filtered['inside:5']).toBeUndefined()
    expect(filtered['inside:7']).toHaveLength(1)
  })

  it('merge pending local boven server', () => {
    const merged = mergeOpenTableOrdersServerWithPendingLocal(
      { 'inside:1': [item] },
      {},
      new Set(['inside:1']),
      { 'inside:1': [item] },
    )
    expect(merged['inside:1']).toHaveLength(1)
  })

  it('committed snapshot wint van lege server zolang slot pending is', () => {
    const merged = mergeOpenTableOrdersServerWithPendingLocal(
      { 'inside:2': [item] },
      {},
      new Set(['inside:2']),
      { 'inside:2': [item] },
    )
    expect(merged['inside:2']).toHaveLength(1)
  })
})