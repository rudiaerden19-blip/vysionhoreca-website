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

- **Dependabot alerts** zet je aan onder GitHub → Settings → Security (lost dit bestand niet automatisch in).
- Geautomatiseerde update-PR’s (indien geconfigureerd) worden handmatig gereviewd; er is geen auto-merge naar `main`.