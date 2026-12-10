import { readFileSync } from 'fs'
import path from 'path'

const root = process.cwd()

function src(rel: string): string {
  return readFileSync(path.join(root, rel), 'utf8')
}

/**
 * Vast contract retail Print Agent + winkelkassa-lade (dec 2026).
 * Voorkomt per ongeluk terugdraaien: geen bureaublad-icoon, Epson-only lade, dubbele shortcuts, horeca-kruisbesmetting.
 */
describe('retail print agent — sacred contract', () => {
  const mainJs = 'apps/vysion-print-agent/main.js'
  const serverJs = 'apps/vysion-print-agent/server.js'
  const retailPs1 = 'apps/vysion-print-agent/open-drawer-retail.ps1'
  const pkg = 'apps/vysion-print-agent/package.json'
  const client = 'src/lib/vysion-print-agent-client.ts'
  const retailPos = 'src/components/retail-kassa/RetailKassaPosClient.tsx'
  const horecaPage = 'src/app/shop/[tenant]/admin/kassa/page.tsx'

  it('retail agent: één bureaublad-snelkoppeling met --open-kassa, geen retail-skip in ensureDesktopShortcut', () => {
    const main = src(mainJs)
    expect(main).toMatch(/function ensureDesktopShortcut/)
    expect(main).not.toMatch(
      /ensureDesktopShortcut[\s\S]*?if \(isRetailAgentInstall\(\)\) return/,
    )
    expect(main).toMatch(/--open-kassa/)
    expect(main).toMatch(/shortcutArgs = isRetailAgentInstall\(\) \? '--open-kassa' : ''/)
    expect(main).toMatch(/launchKassaFromDesktop/)
  })

  it('retail agent: TD80-lade bytes en profile op /drawer en in bon-stream', () => {
    const server = src(serverJs)
    expect(server).toMatch(/DRAWER_KICK_TD80_RETAIL/)
    expect(server).toMatch(/retailDrawerKickForProfile/)
    expect(server).toMatch(/embedRetailDrawerAfterInit\(payloadMain, cfg\.printerProfile\)/)
    expect(server).toMatch(/-PrinterProfile/)
    expect(server).toMatch(/function shouldEmbedRetailDrawerInBon/)
    expect(server).toMatch(/function isRetailAgentBuild/)

    const ps1 = src(retailPs1)
    expect(ps1).toMatch(/PrinterProfile/)
    expect(ps1).toMatch(/0x10,\s*0x14/)
  })

  it('retail dist: marker + geen NSIS bureaublad-icoon', () => {
    const json = src(pkg)
    expect(json).toMatch(/dist:retail/)
    expect(json).toMatch(/retail-agent\.marker/)
    expect(json).toMatch(/createDesktopShortcut=false/)
  })

  it('website: lade-knop en contant-print zonder GDI openDrawer', () => {
    expect(src(client)).toMatch(/retailDrawer\?: boolean/)
    expect(src(client)).toMatch(/retailIntegratedDrawer\?: boolean/)
    expect(src(client)).toMatch(/retailDrawer: true, drawerKickMode: 'raw'/)

    expect(src(retailPos)).toMatch(/openCashDrawer\(undefined, \{ retailDrawer: true \}\)/)

    const receipt = src('src/lib/retail-kassa-receipt.ts')
    expect(receipt).toMatch(/openDrawer:\s*false/)
    expect(receipt).toMatch(/retailIntegratedDrawer:\s*true/)
    expect(receipt).toMatch(/drawerKickMode:\s*'raw'/)
  })

  it('horeca-kassa blijft buiten retail print-pad', () => {
    const horeca = src(horecaPage)
    expect(horeca).not.toMatch(/retailDrawer/)
    expect(horeca).not.toMatch(/retailIntegratedDrawer/)
    expect(horeca).not.toMatch(/retail-kassa-receipt/)
    expect(horeca).toMatch(/kassaPaidReceiptCopyCount/)
  })
})