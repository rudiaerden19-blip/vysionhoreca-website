-- Studio rij wide15_fhd met eerste ship-defaults (392/5/1.05) blokkeerde code-deploys.
-- Verwijder alleen die legacy velden; echte tunings (andere waarden) blijven staan.

UPDATE public.kassa_viewport_profile_settings
SET
  settings = settings - 'sidebarWidthPx' - 'menuClassicGridCols' - 'menuTileHeightBoost',
  updated_at = now()
WHERE tenant_slug = '_platform'
  AND profile_id = 'wide15_fhd'
  AND (
    (settings->>'sidebarWidthPx')::numeric = 392
    OR (settings->>'menuClassicGridCols')::numeric = 5
    OR (settings->>'menuTileHeightBoost')::numeric = 1.05
  );