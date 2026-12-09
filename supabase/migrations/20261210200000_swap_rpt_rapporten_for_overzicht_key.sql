-- Oude «Rapportages»-submenu (X/Z op /rapporten) vervangen door omzet-overzicht.
-- Verwijdert sm_rpt_rapporten; zet sm_rpt_overzicht aan waar rapporten/Z/kasboek actief is.

UPDATE tenants
SET enabled_modules = sub.merged
FROM (
  SELECT
    t.id,
    (
      SELECT jsonb_object_agg(e.key, e.value)
      FROM jsonb_each(
        (
          COALESCE(t.enabled_modules::jsonb, '{}'::jsonb)
          - 'sm_rpt_rapporten'
        ) || CASE
          WHEN COALESCE(t.enabled_modules::jsonb, '{}'::jsonb) ? 'sm_rpt_rapporten'
            OR COALESCE(t.enabled_modules::jsonb, '{}'::jsonb) ->> 'rapporten' = 'true'
            OR COALESCE(t.enabled_modules::jsonb, '{}'::jsonb) ->> 'sm_rpt_z' = 'true'
            OR COALESCE(t.enabled_modules::jsonb, '{}'::jsonb) ->> 'sm_rpt_kasboek' = 'true'
          THEN jsonb_build_object('sm_rpt_overzicht', true)
          ELSE '{}'::jsonb
        END
      ) AS e(key, value)
    ) AS merged
  FROM tenants t
  WHERE t.enabled_modules IS NOT NULL
) sub
WHERE tenants.id = sub.id;