# The Lagoon — geen wijzigingen

Productie-tenant **The Lagoon**: agents en refactors mogen **niets** aanpassen dat Lagoon gedrag of configuratie raakt.

## Scope

- Lagoon-specifieke libs en routes (`lagoon-*`, `kassa-jeton-*`, `kassa-lagoon-*`, jeton-rapporten, keukenscherm-filters).
- `isTheLagoonTenant()` / tenant-slug takken in gedeelde UI (o.a. horeca-kassa).
- Lagoon Supabase-scripts en tenant-instellingen.

## Ontgrendeling

Alleen als de eigenaar in **dezelfde** opdracht schrijft: **THE LAGOON MAG WIJZIGEN**, met concrete bestanden + verplichte tests (jetons, lagoon-vat, lagoon-kitchen-screen).

## Testbeperking

Zonder handmatige kassa-test op Lagoon: geen “optimalisatie”-PR’s die Lagoon raken — risico is voor de zaak, niet voor de agent.