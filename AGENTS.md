# AGENTS.md

## Cursor Cloud specific instructions

Deze sectie is voor toekomstige cloud agents. Het update-script (`npm install`) draait al
automatisch bij het opstarten, dus hier staan alleen niet-voor-de-hand-liggende weetjes.

### Wat is dit
Eén multi-tenant horeca SaaS (Next.js 14, App Router). **De repo-root ís de website** — er is
geen aparte `website/`-map. De enige losse app is de Print Agent onder `apps/vysion-print-agent/`
(NIET aanraken, zie `.cursor/rules/no-print-agent.mdc`).
De **horeca-kassa** (`src/app/shop/[tenant]/admin/kassa/`) **nooit aanraken**
(zie `.cursor/rules/horeca-kassa-never-touch.mdc`). Retail-kassa is een apart pad.

### Standaardcommando's (zie `package.json` scripts)
- Dev server: `npm run dev` → http://localhost:3000
- Lint: `npm run lint` · Types: `npx tsc --noEmit` · Tests: `npm test`
- **Lockfile / GitHub Actions:** runners gebruiken **npm 10** (niet per se jouw lokale npm 11). Na `package.json`-deps wijzigen: `npm run lockfile:sync-ci` en `package-lock.json` committen; check: `npm run lockfile:verify-ci`.
- Vóór wijzigingen aan de kassa-flow verplicht (zie `.cursor/rules/kassa-park-to-table-sacred.mdc`):
 `npm test -- --testPathPatterns=kassa-table-park-flow` en `npm test -- --testPathPatterns=controlled-number-input`.
- Vóór wijzigingen aan **op rekening v2** (zie `.cursor/rules/kassa-name-account-v2-sacred.mdc`):
  `npm test -- --testPathPatterns=kassa-name-account` en `npm test -- --testPathPatterns=kassa-name-tabs-cache` en `npm test -- --testPathPatterns=kassa-name-account-modal-ui`.
- **AZERTY-toetsenbord + snelteksten + numpad-opmerking (nov 2026 werkend): NOOIT AANRAKEN** zonder ontgrendeling in de opdracht («JE MAG HET TOETSENBORD / OSK / SNELTEKSTEN WIJZIGEN»). Zie `.cursor/rules/kassa-osk-snelteksten-sacred.mdc`. Zelfde OSK-code voor **alle** tenants. Verplichte tests bij wél wijzigen:
  `npm test -- --testPathPatterns=kassa-osk-line-shortcuts`, `kassa-azerty-osk`, `kassa-numpad-custom-amount`, `kassa-cart-line-key`.
- **Retail Verkoopprijs (dec 2026, werkend): NOOIT AANRAKEN** zonder «JE MAG DE RETAIL VERKOOPPRIJS-POPUP WIJZIGEN». Zie `.cursor/rules/retail-price-fix-typing-sacred.mdc`. Touch → AZERTY op naam/prijs, `bindActiveField`, hoofdletter productnaam. Tests: `npm run test:retail-verkoopprijs-sacred`. CI: `.github/workflows/retail-verkoopprijs-sacred.yml`.
- **Retail Nieuw product — barcode-scan (dec 2026): NOOIT AANRAKEN** zonder ontgrendeling («JE MAG DE RETAIL PRODUCT-BARCODE SCAN WIJZIGEN»). Zie `.cursor/rules/retail-product-barcode-sacred.mdc`. Scan moet in `data-testid="retail-product-barcode"`. Test: `npm test -- --testPathPatterns=retail-product-barcode-key`.
- **Retail fruit per kilo (dec 2026): NOOIT AANRAKEN** zonder ontgrendeling («JE MAG DE RETAIL FRUIT FLOW WIJZIGEN»). Zie `.cursor/rules/retail-fruit-per-kg-sacred.mdc`. Knop Fruit, kg-catalogus, gewicht-popup, admin-vinkje. Test: `npm test -- --testPathPatterns=retail-fruit-weight`.
- **Retail Print Agent / TD80-lade / USB Mirams (dec 2026): NOOIT AANRAKEN** zonder «JE MAG DE RETAIL PRINT AGENT WIJZIGEN». Zie `.cursor/rules/retail-print-agent-sacred.mdc`. Horeca-kassa (`admin/kassa`) en andere tenants niet mee wijzigen. Tests: `retail-print-agent-sacred-contract`, `retail-kassa-receipt-print`, `print-agent-horeca-retail-isolation`.
- **The Lagoon jetons: NOOIT AANRAKEN** (geen retail/Mirams/algemene taken). Alleen tenant The Lagoon. Zie `.cursor/rules/lagoon-jetons-sacred.mdc`. Ontgrendeling: «JE MAG THE LAGOON JETONS WIJZIGEN». Tests: `kassa-jeton-math`, `kassa-jeton-overview`, `kassa-jeton-quick-success-flow`.
- **Vysion Music playback/flow niet aanraken** (zie `.cursor/rules/vysion-music-playback-sacred.mdc`) — alleen Soundtrack-lijsten/sync/API zonder `VysionMusicClient` transport.
- **The Lagoon BTW 21%** (zie `.cursor/rules/lagoon-vat-sacred.mdc`): altijd via `src/lib/lagoon-vat.ts` + Lagoon-tests; geen globale `?? 6` in kassa/Z-paden zonder `resolveTenantBtwPercentage(tenantSlug, …)`.

### Env / secrets (belangrijk, niet vanzelfsprekend)
- De app **start prima zonder** `.env.local`; ontbrekende Supabase/Stripe/Zoho/Redis-config leidt
  niet tot een crash. `src/lib/supabase.ts` logt alleen een warning en zet de client op `null`.
- Zonder secrets meldt `GET /api/health` `status: "degraded"` met alle services `not_configured`.
  Publieke marketing-pagina's en veel `/shop/[tenant]`-routes geven dan nog steeds HTTP 200 (graceful
  degradatie); échte DB-flows (registratie, inloggen, bestellingen, kassa opslaan) werken pas met
  Supabase-keys in `.env.local` (zie `.env.local.example`): `NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- i18n is **niet padgebaseerd**: `/en` en `/de` bestaan niet (404). Taal wisselt client-side via
  `src/i18n/LanguageContext.tsx` (cookie). Locale-bestanden staan in `messages/*.json` — bij tekst
  wijzigen alle talen bijwerken (zie `.cursor/rules/i18n-all-locales.mdc`).

### Supabase migraties (Data API grants)
- Nieuwe tabellen in `public` moeten in **dezelfde** migratie expliciete `GRANT` hebben voor `service_role` (en zo nodig `anon`/`authenticated`). Zie `.cursor/rules/supabase-data-api-grants.mdc`. Bestaande productietabellen hoef je niet retroactief te fixen.

### Onschuldige meldingen (geen actie nodig)
- `⚠ Found lockfile missing swc dependencies, patching...` gevolgd door
  `⨯ Failed to patch lockfile ... reading 'os'`: Next probeert pakketinfo van de npm-registry te
  halen; in de sandbox is er geen netwerk daarheen. De dev-server en Jest draaien gewoon door.
- `@sentry/nextjs DEPRECATION WARNING`-regels bij dev/test zijn onschuldig.
