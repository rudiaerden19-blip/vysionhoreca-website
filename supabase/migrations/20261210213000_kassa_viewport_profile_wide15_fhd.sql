-- Nieuw platform-profiel: 15″ Full HD 1920×1080 (los van wide15 1366×768 en default 21″)

ALTER TABLE public.kassa_viewport_profile_settings
  DROP CONSTRAINT IF EXISTS kassa_viewport_profile_settings_profile_chk;

ALTER TABLE public.kassa_viewport_profile_settings
  ADD CONSTRAINT kassa_viewport_profile_settings_profile_chk CHECK (
    profile_id IN (
      'wide15',
      'wide1024',
      'wide15_fhd',
      'sxga',
      'default',
      'ipad_129',
      'ipad_10'
    )
  );