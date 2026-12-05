import { readFileSync } from 'fs'
import path from 'path'

const root = process.cwd()

function src(rel: string): string {
  return readFileSync(path.join(root, rel), 'utf8')
}

/**
 * Vast contract: winkelkassa-bonwijzigingen raken horeca/keuken/bestellingen-print niet.
 * Faalt de build als iemand retail-bonlogica in kassa/page trekt of gedeelde agent-code wijzigt zonder review.
 */
describe('print agent — horeca vs retail isolatie', () => {
  const horecaPage = 'src/app/shop/[tenant]/admin/kassa/page.tsx'
  const retailReceipt = 'src/lib/retail-kassa-receipt.ts'
  const agentClient = 'src/lib/vysion-print-agent-client.ts'
  const agentServer = 'apps/vysion-print-agent/server.js'

  it('horeca-kassa importeert geen retail-bonmodule en gebruikt eigen printReceipt', () => {
    const page = src(horecaPage)
    expect(page).not.toMatch(/retail-kassa-receipt/)
    expect(page).not.toMatch(/retail-kassa\/receipt-layout/)
    expect(page).not.toMatch(/printRetailKassaReceipt/)
    expect(page).toMatch(/const paidCopies = 2/)
    expect(page).toMatch(/sendToVysionPrintAgent\(/)
    expect(page).toMatch(/copies: isVatInvoice \? 1 : isDraft \? draftCopies : paidCopies/)
  })

  it('printRetailKassaReceipt bestaat alleen in retail-module en wordt alleen vanuit retail POS aangeroepen', () => {
    expect(src(retailReceipt)).toMatch(/export async function printRetailKassaReceipt/)
    expect(src(retailReceipt)).toMatch(/copies:\s*1/)
    expect(src(retailReceipt)).toMatch(/buildRetailPrintAgentOrderData/)
    expect(src(retailReceipt)).not.toMatch(/buildKassaPrintAgentOrderItem/)
    expect(src(retailReceipt)).toMatch(/drawerKickTiming:\s*'before_print'/)
    expect(src(horecaPage)).not.toMatch(/drawerKickTiming/)

    const retailPos = src('src/components/retail-kassa/RetailKassaPosClient.tsx')
    expect(retailPos).toMatch(/printRetailKassaReceipt/)
    expect(retailPos).not.toMatch(/admin\/kassa/)

    const horeca = src(horecaPage)
    expect(horeca).not.toMatch(/printRetailKassaReceipt/)
  })

  it('andere productie-callers van sendToVysionPrintAgent zijn niet de retail-thermische bon', () => {
    const nameAccount = src('src/lib/kassa-name-account-receipt.ts')
    expect(nameAccount).toMatch(/copies:\s*2/)
    expect(nameAccount).not.toMatch(/retail-kassa-receipt/)

    for (const rel of [
      'src/app/keuken/[tenant]/page.tsx',
      'src/app/shop/[tenant]/admin/bestellingen/page.tsx',
      'src/app/shop/[tenant]/display/page.tsx',
    ]) {
      const body = src(rel)
      expect(body).toMatch(/sendToVysionPrintAgent\(/)
      expect(body).not.toMatch(/printRetailKassaReceipt/)
      expect(body).not.toMatch(/buildRetailThermalBonLines/)
    }
  })

  it('gedeelde print-client en lokale agent-server bevatten geen retail-bonlayout', () => {
    const client = src(agentClient)
    expect(client).toMatch(/copies: body\.copies/)
    expect(client).not.toMatch(/retail-kassa/)
    expect(client).not.toMatch(/buildRetailThermalBonLines/)

    const server = src(agentServer)
    expect(server).toMatch(/function buildRichReceipt/)
    expect(server).not.toMatch(/retail-kassa-receipt/)
    expect(server).not.toMatch(/Ontvangen/)
  })

  it('succesmodal: horeca gebruikt default variant; retail-layout alleen bij receiptVariant retail', () => {
    const modal = src('src/components/kassa/KassaSuccessReceiptModal.tsx')
    expect(modal).toMatch(/receiptVariant = 'default'/)
    expect(modal).toMatch(/showRetailPaper = receiptVariant === 'retail'/)

    const horeca = src(horecaPage)
    expect(horeca).toMatch(/<KassaSuccessReceiptModal/)
    expect(horeca).not.toMatch(/receiptVariant="retail"/)
  })
})