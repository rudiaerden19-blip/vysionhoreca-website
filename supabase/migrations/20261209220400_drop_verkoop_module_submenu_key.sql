-- Verwijderde modules: submenu-keys uit tenant enabled_modules.
UPDATE tenants
SET enabled_modules = sub.cleaned
FROM (
  SELECT
    t.id,
    COALESCE(
      (
        SELECT jsonb_object_agg(e.key, e.value)
        FROM jsonb_each(COALESCE(t.enabled_modules::jsonb, '{}'::jsonb)) AS e(key, value)
        WHERE e.key NOT IN (
          'sm_rpt_verkoop',
          'sm_rpt_populair',
          'sm_music',
          'sm_vysion_music'
        )
      ),
      '{}'::jsonb
    ) AS cleaned
  FROM tenants t
  WHERE t.enabled_modules IS NOT NULL
) sub
WHERE tenants.id = sub.id;