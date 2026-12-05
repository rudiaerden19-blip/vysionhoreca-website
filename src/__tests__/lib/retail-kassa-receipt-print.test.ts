import { readFileSync } from 'fs'
import path from 'path'

import type { KassaLastOrderReceipt } from '@/lib/kassa-cart-types'
import type { RetailReceiptI18n } from '@/lib/retail-kassa-receipt'
import {
  buildRetailThermalBonLines,
  retailKassaOpensCashDrawerWithPrint,
} from '@/lib/retail-kassa-receipt'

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

describe('retail kassa bon print (website → agent)', () => {
  it('kassalade: alleen na contante bon (niet PIN/split/concept)', () => {
    const cash = { ...minimalOrder(), paymentMethod: 'CASH' as const }
    expect(retailKassaOpensCashDrawerWithPrint(cash)).toBe(true)
    expect(retailKassaOpensCashDrawerWithPrint({ ...cash, paymentMethod: 'CARD' })).toBe(false)
    expect(retailKassaOpensCashDrawerWithPrint({ ...cash, paymentMethod: 'SPLIT' })).toBe(false)
    expect(retailKassaOpensCashDrawerWithPrint(cash, true)).toBe(false)
  })
  it('thermal bon: subtotaal, BTW, één totaal — geen Ontvangen/Retour', () => {
    const lines = buildRetailThermalBonLines({
      tenantInfo: null,
      order: minimalOrder(),
      labels,
      locale: 'nl',
    })
    const text = lines.join('\n')
    expect(text).toContain('Subtotaal')
    expect(text).toContain('BTW')
    expect(text).not.toContain('Ontvangen')
    expect(text).not.toContain('Retour')
    const totaalSectionHeaders = lines.filter((l) => l.trim() === 'TOTAAL')
    expect(totaalSectionHeaders).toHaveLength(0)
    const totaalAmountRows = lines.filter((l) => /^TOTAAL/i.test(l.trim()) && l.includes('EUR'))
    expect(totaalAmountRows).toHaveLength(1)
  })

  it('retail print stuurt orderData (zelfde agent-pad als horeca), behalve BTW-factuur', () => {
    const retailReceipt = readFileSync(
      path.join(process.cwd(), 'src/lib/retail-kassa-receipt.ts'),
      'utf8',
    )
    expect(retailReceipt).toMatch(/buildRetailPrintAgentOrderData/)
    expect(retailReceipt).toMatch(/orderData:\s*printOrderData/)
    expect(retailReceipt).toMatch(/retailCustomerInvoice/)
    expect(retailReceipt).not.toMatch(/buildKassaPrintAgentOrderItem/)
    expect(retailReceipt).toMatch(/companionKitchen:\s*false/)
    expect(retailReceipt).toMatch(/openDrawer:\s*false/)
    expect(retailReceipt).toMatch(/retailKickCashDrawerBeforeBon/)
    const drawerIdx = retailReceipt.indexOf('await retailKickCashDrawerBeforeBon()')
    const printIdx = retailReceipt.indexOf('sendToVysionPrintAgent(')
    expect(drawerIdx).toBeGreaterThan(-1)
    expect(printIdx).toBeGreaterThan(drawerIdx)
    expect(retailReceipt).toMatch(/postAttempts:\s*1/)
  })

  it('retail print stuurt copies: 1; horeca-kassa blijft 2 betaalde kopieën', () => {
    const retailReceipt = readFileSync(
      path.join(process.cwd(), 'src/lib/retail-kassa-receipt.ts'),
      'utf8',
    )
    expect(retailReceipt).toMatch(/copies:\s*1/)
    expect(retailReceipt).toMatch(/receiptMode:\s*'kassa'/)
    expect(retailReceipt).not.toMatch(/copies:\s*isDraft\s*\?\s*1\s*:\s*2/)

    const horecaPage = readFileSync(
      path.join(process.cwd(), 'src/app/shop/[tenant]/admin/kassa/page.tsx'),
      'utf8',
    )
    expect(horecaPage).toMatch(/const paidCopies = 2/)
  })
})