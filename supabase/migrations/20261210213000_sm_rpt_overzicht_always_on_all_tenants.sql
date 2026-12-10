-- Omzet-overzicht: standaard aan voor elke tenant (superadmin togglet dit niet meer uit).
UPDATE tenants
SET enabled_modules = (
  COALESCE(enabled_modules::jsonb, '{}'::jsonb) || jsonb_build_object('sm_rpt_overzicht', true)
);