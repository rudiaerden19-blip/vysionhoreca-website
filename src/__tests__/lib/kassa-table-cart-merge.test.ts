import {
  mergeCartLinesForTable,
  parkedTableLinesMinusCartRound,
} from '@/lib/kassa-table-cart-merge'
import type { KassaCartItem } from '@/lib/kassa-cart-types'

function line(id: string, qty: number, cartKey?: string): KassaCartItem {
  return {
    product: {
      id,
      tenant_slug: 't',
      category_id: null,
      name: `Product ${id}`,
      description: '',
      price: 2,
      image_url: '',
      is_active: true,
      sort_order: 0,
      allergens: [],
    },
    quantity: qty,
    cartKey: cartKey ?? id,
  }
}

describe('mergeCartLinesForTable', () => {
  it('merges parked lines with new cart round by cartKey', () => {
    const parked = [line('cola', 1)]
    const round = [line('friet', 2)]
    const merged = mergeCartLinesForTable(parked, round)
    expect(merged).toHaveLength(2)
    expect(merged.find((l) => l.cartKey === 'cola')?.quantity).toBe(1)
    expect(merged.find((l) => l.cartKey === 'friet')?.quantity).toBe(2)
  })

  it('adds quantities for same cartKey', () => {
    const parked = [line('cola', 1)]
    const round = [line('cola', 1)]
    const merged = mergeCartLinesForTable(parked, round)
    expect(merged).toHaveLength(1)
    expect(merged[0].quantity).toBe(2)
  })

  it('keeps separate lines when lineNote differs', () => {
    const a = { ...line('brood', 1, 'brood-n-one'), lineNote: 'Ahmed' }
    const b = { ...line('brood', 1, 'brood-n-two'), lineNote: 'Sara' }
    const merged = mergeCartLinesForTable([a], [b])
    expect(merged).toHaveLength(2)
    expect(merged.find((l) => l.lineNote === 'Ahmed')?.quantity).toBe(1)
  })
})

describe('parkedTableLinesMinusCartRound', () => {
  it('splitst DB-mand van lopende kar op cartKey', () => {
    const parked = [line('spa', 1)]
    const cart = [line('spa', 1)]
    expect(parkedTableLinesMinusCartRound(parked, cart)).toHaveLength(0)
    expect(mergeCartLinesForTable(parkedTableLinesMinusCartRound(parked, cart), cart)).toEqual(
      expect.arrayContaining([expect.objectContaining({ cartKey: 'spa', quantity: 1 })]),
    )
  })

  it('houdt oudere tafelhoeveelheid los van karronde', () => {
    const parked = [line('spa', 2)]
    const cart = [line('spa', 1)]
    const split = parkedTableLinesMinusCartRound(parked, cart)
    expect(split).toHaveLength(1)
    expect(split[0].quantity).toBe(1)
    const bill = mergeCartLinesForTable(split, cart)
    expect(bill.find((l) => l.cartKey === 'spa')?.quantity).toBe(2)
  })
})
