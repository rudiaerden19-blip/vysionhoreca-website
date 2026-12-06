# Beveiliging

## Melden van een kwetsbaarheid

Stuur geen security-issues als publieke GitHub-issue.

Mail in het kort wat je gevonden hebt (stappen, impact, eventueel POC) naar:

**[info@vysionhoreca.com](mailto:info@vysionhoreca.com?subject=Vysion%20security%20melding)**

We reageren zo snel mogelijk (doel: binnen enkele werkdagen) en houden je op de hoogte van de afhandeling.

## Geen secrets in deze repository

- Geen API-keys, wachtwoorden, `.env`-inhoud of Stripe/Supabase service-role keys in git.
- Alleen `.env.local` lokaal of secrets in **Vercel** / **Supabase** dashboard.
- Zie `.env.local.example` voor benodigde variabelen zonder echte waarden.

## Dependency-updates

- **Dependabot alerts** aan onder GitHub → Settings → Security.
- **Geen** wekelijkse “bump all deps”-PR’s (`open-pull-requests-limit: 0` in `.github/dependabot.yml`) — grote upgrades (bijv. Next major) horen bewust, niet via auto-PR.
- **Dependabot security updates** → bij voorkeur **uit** (Settings → Security). Die openen wél PR’s + Vercel-previews; CVE’s zie je nog via **alerts**. Handmatige fixes: `npm update` + `npm run lockfile:sync-ci` op `main`.