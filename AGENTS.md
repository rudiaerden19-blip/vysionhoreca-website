# AGENTS.md

Multi-tenant Next.js (repo-root = website). **Regels:** `.cursor/rules/00-core.mdc`, `01-no-touch.mdc`, `02-workflow.mdc`. Uitgebreide oude rules: `docs/cursor-rules-archive/`.

- **Horeca-kassa** `src/app/shop/[tenant]/admin/kassa/` — niet wijzigen zonder ontgrendeling in `01-no-touch.mdc`.
- **The Lagoon** — **geen wijzigingen** (geen refactor, geen gedeelde kassa-meelift). Alleen met **THE LAGOON MAG WIJZIGEN** in dezelfde opdracht. Zie `01-no-touch.mdc` § The Lagoon.
- **Retail-kassa** — `src/components/retail-kassa/**`, `admin/retail-kassa/**`.
- **Print agent** — `apps/vysion-print-agent/` niet aanraken tenzij ontgrendeld.

**Checks:** `npx tsc --noEmit` · `npm test` · commit/push **alleen** op verzoek gebruiker.

**Lockfile CI:** npm 10 — na deps: `npm run lockfile:sync-ci`.

Onschuldig: lockfile SWC-patch warnings in sandbox; Sentry deprecation bij test.