import { parseOrderItemsFromStorage } from '@/lib/order-items-json'

describe('parseOrderItemsFromStorage', () => {
  it('array en lege waarden', () => {
    expect(parseOrderItemsFromStorage(null)).toEqual([])
    expect(parseOrderItemsFromStorage([{ name: 'A' }])).toEqual([{ name: 'A' }])
  })

  it('json-string en dubbel-gecodeerd', () => {
    const one = JSON.stringify([{ product_name: 'Jeton', total_price: 8.5 }])
    expect(parseOrderItemsFromStorage(one)).toEqual([
      { product_name: 'Jeton', total_price: 8.5 },
    ])
    expect(parseOrderItemsFromStorage(JSON.stringify(one))).toEqual([
      { product_name: 'Jeton', total_price: 8.5 },
    ])
  })
})