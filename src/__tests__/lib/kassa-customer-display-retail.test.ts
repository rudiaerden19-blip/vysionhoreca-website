import { buildRetailCustomerDisplayLines } from '@/lib/kassa-customer-display-retail'
import type { RetailCartLine } from '@/lib/retail-pos-catalog'
import type { RetailSalePrice } from '@/lib/retail-sale-pricing'

describe('buildRetailCustomerDisplayLines', () => {
  it('uses priced line totals and quantity', () => {
    const cart: RetailCartLine[] = [
      {
        sku: {
          lineKey: 'p:1',
          productId: '1',
          name: 'Brood',
          price: 3,
        } as RetailCartLine['sku'],
        quantity: 2,
      },
    ]
    const priced: RetailSalePrice = {
      lines: [{ key: 'p:1', payable: 5.5, vatRate: 21, baseExcl: 4.55, tax: 0.95 }],
      total: 5.5,
      subtotalExcl: 4.55,
      totalTax: 0.95,
      discountEuro: 0,
      vatSplit: [{ rate: 21, baseExcl: 4.55, tax: 0.95 }],
    }
    expect(buildRetailCustomerDisplayLines(cart, priced)).toEqual([
      { label: 'Brood', qty: 2, lineTotal: 5.5 },
    ])
  })
})