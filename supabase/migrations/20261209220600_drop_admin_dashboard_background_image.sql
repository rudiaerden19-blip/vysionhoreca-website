-- Overzicht omzet-module verwijderd: achtergrondkolom niet meer gebruikt.
ALTER TABLE tenant_settings
  DROP COLUMN IF EXISTS admin_dashboard_background_image;