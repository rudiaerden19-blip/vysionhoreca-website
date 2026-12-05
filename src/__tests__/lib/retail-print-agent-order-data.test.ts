import type { KassaLastOrderReceipt } from '@/lib/kassa-cart-types'
import type { RetailReceiptI18n } from '@/lib/retail-kassa-receipt'
import { buildRetailPrintAgentOrderData } from '@/lib/retail-print-agent-order-data'

const labels: RetailReceiptI18n = {
  defaultBusinessName: 'Test',
  orderTypeTakeaway: '',
  receiptNo: 'Bon',
  invoiceTitle: 'Factuur',
  invoiceNo: 'Factuur',
  customerVatLabel: (v) => `BTW ${v}`,
  telPrefix: 'Tel',
  subtotal: 'Subtotaal',
  vatLabel: (r) => `BTW ${r}%`,
  total: 'Totaal',
  paidWith: '',
  payCash: 'Contant',
  payCard: 'PIN',
  payIdeal: 'iDEAL',
  payBancontact: 'Bancontact',
  paidSplit: () => '',
  businessVatLabel: (v) => `BTW ${v}`,
  thanks: 'Bedankt',
  draftBanner: 'Concept',
  draftNotPaid: 'Niet betaald',
  draftFooter: 'Concept',
  receiptBonNrPrefix: 'Bonnr ',
  receiptDocumentTitle: 'VERKOOPSBON',
  sectionOrderBar: 'BESTELLING',
  sectionTotalBar: 'TOTAAL',
  sectionVatBar: 'BTW',
  receivedLabel: 'Ontvangen',
  changeLabel: 'Retour',
  payPin: 'PIN',
  paymentMethodLine: (m) => `Betaald: ${m}`,
  vatSingleLabel: 'BTW',
  vatColBtwPct: '',
  vatColBtw: '',
  vatColExcl: '',
  vatColIncl: '',
  thanksFarewell: 'Tot ziens',
  receiptDiscount: 'Korting',
}

function minimalOrder(): KassaLastOrderReceipt {
  return {
    orderNumber: 42,
    items: [
      {
        product: {
          tenant_slug: 't',
          category_id: null,
          name: 'Brood',
          description: '',
          price: 3,
          image_url: '',
          is_active: true,
          is_popular: false,
          sort_order: 0,
          allergens: [],
          id: '1',
        },
        quantity: 1,
        cartKey: 'k',
      },
    ],
    total: 3,
    subtotalExclVat: 2.48,
    totalTax: 0.52,
    vatSplit: [{ rate: 21, baseExcl: 2.48, tax: 0.52 }],
    paymentMethod: 'CARD',
    orderType: 'TAKEAWAY',
    tableNumber: '',
    createdAt: new Date('2026-12-05T12:00:00'),
  }
}

describe('buildRetailPrintAgentOrderData', () => {
  it('maps line totals and BTW for agent rich receipt', () => {
    const data = buildRetailPrintAgentOrderData(minimalOrder(), labels, null)
    expect(data.items).toHaveLength(1)
    expect(data.items[0]).toMatchObject({ quantity: 1, name: 'Brood', price: 3 })
    expect(data.subtotal).toBe(2.48)
    expect(data.tax).toBe(0.52)
    expect(data.total).toBe(3)
    expect(data.orderNumber).toBe('42')
  })

  it('kg lines use weight in name and line price as payable', () => {
    const order: KassaLastOrderReceipt = {
      ...minimalOrder(),
      items: [
        {
          product: {
            tenant_slug: 't',
            category_id: null,
            name: 'Banaan',
            description: '',
            price: 2.5,
            image_url: '',
            is_active: true,
            is_popular: false,
            sort_order: 0,
            allergens: [],
            id: '1',
            retail_sale_unit: 'kg',
          },
          quantity: 0.5,
          cartKey: 'k',
        },
      ],
      total: 1.25,
      subtotalExclVat: 1.03,
      totalTax: 0.22,
    }
    const data = buildRetailPrintAgentOrderData(order, labels, null)
    expect(data.items[0].quantity).toBe(1)
    expect(data.items[0].name).toContain('0,500 kg')
    expect(data.items[0].name).toContain('Banaan')
    expect(data.items[0].price).toBe(1.25)
  })
})