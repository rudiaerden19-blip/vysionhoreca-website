# Losse SQL-bestanden in `supabase/`

Dit zijn **geen** officiële `supabase/migrations/`-bestanden. Ze zijn historische scripts; productie draait op genummerde migraties.

- **Aantal (dec 2026):** zie `docs/supabase-loose-sql-inventory.txt` (lijst gegenereerd met `find supabase -maxdepth 1 -name '*.sql'`).
- **Beleid:** niet verwijderen zonder review; nieuwe schema-wijzigingen alleen via `supabase/migrations/`.

Her-genereren:

```bash
find supabase -maxdepth 1 -name '*.sql' -type f | sort > docs/supabase-loose-sql-inventory.txt
```