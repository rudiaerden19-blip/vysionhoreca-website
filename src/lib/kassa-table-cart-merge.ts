import type { KassaCartItem } from '@/lib/kassa-cart-types'

function cloneCartLine(line: KassaCartItem): KassaCartItem {
  return {
    ...line,
    product: { ...line.product },
    choices: line.choices?.map((c) => ({ ...c })),
    lineNote: line.lineNote,
    lineNoteAsReceiptName: line.lineNoteAsReceiptName,
  }
}

/** Lopende tafelmand + nieuwe karronde (zelfde cartKey → hoeveelheden optellen). */
export function mergeCartLinesForTable(
  parkedOnTable: KassaCartItem[],
  cartRound: KassaCartItem[],
): KassaCartItem[] {
  const map = new Map<string, KassaCartItem>()
  for (const line of parkedOnTable) {
    if (!line?.cartKey) continue
    map.set(line.cartKey, cloneCartLine(line))
  }
  for (const line of cartRound) {
    if (!line?.cartKey) continue
    const prev = map.get(line.cartKey)
    if (prev) {
      map.set(line.cartKey, {
        ...prev,
        quantity: prev.quantity + line.quantity,
      })
    } else {
      map.set(line.cartKey, cloneCartLine(line))
    }
  }
  return [...map.values()]
}

/**
 * Open tafelmand vs lopende kar: DB mag alleen vastgelegde regels hebben, maar bij pull kan
 * een slot nog een oude merge bevatten — splits dan mand minus wat al in de kar staat.
 */
export function parkedTableLinesMinusCartRound(
  parkedOnTable: KassaCartItem[],
  cartRound: KassaCartItem[],
): KassaCartItem[] {
  if (cartRound.length === 0) return parkedOnTable.map(cloneCartLine)
  const qtyInCart = new Map<string, number>()
  for (const line of cartRound) {
    if (!line?.cartKey) continue
    qtyInCart.set(line.cartKey, (qtyInCart.get(line.cartKey) ?? 0) + line.quantity)
  }
  const out: KassaCartItem[] = []
  for (const line of parkedOnTable) {
    if (!line?.cartKey) continue
    const inCart = qtyInCart.get(line.cartKey) ?? 0
    const remaining = line.quantity - inCart
    if (remaining <= 0) continue
    out.push({ ...cloneCartLine(line), quantity: remaining })
  }
  return out
}
