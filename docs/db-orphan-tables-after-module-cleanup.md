# DB-tabellen na verwijderde modules (beleid)

De app-UI en API voor onderstaande modules zijn verwijderd. **Tabellen blijven** op productie tot een bewuste migratie.

| Module (weg) | Tabellen / kolommen | App vandaag |
|--------------|---------------------|-------------|
| WhatsApp-bestellen | `whatsapp_settings`, `whatsapp_messages`, `whatsapp_sessions`, … | Alleen nog tenant-delete via superadmin |
| Bedrijfsanalyse | `fixed_costs`, `variable_costs`, `business_targets`, `daily_sales` | Idem |
| — | `webshop_browser_sessions.whatsapp_phone` | Kolom ongebruikt; niet meer via browser-session API |

**Niet automatisch droppen** zonder export/akkoord tenant-eigenaar. Optioneel later: één migratie `DROP TABLE` + kolom-drop + `VACUUM` op staging eerst.

**Tenant keys:** `sm_online_whatsapp`, `sm_rpt_analyse`, `sm_retail_product_intake`, `sm_rpt_rapporten` (gecombineerde Rapportages-pagina) — migraties `20261209220500`–`20261209220900` + `20261210200000`. **Omzet:** `sm_rpt_overzicht` → `/admin/rapporten/overzicht`.