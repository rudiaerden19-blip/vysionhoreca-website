-- Nieuw platform-profiel: 15″ 1024×768 (los van wide15 1366×768)

ALTER TABLE public.kassa_viewport_profile_settings
  DROP CONSTRAINT IF EXISTS kassa_viewport_profile_settings_profile_chk;

ALTER TABLE public.kassa_viewport_profile_settings
  ADD CONSTRAINT kassa_viewport_profile_settings_profile_chk CHECK (
    profile_id IN ('wide15', 'wide1024', 'sxga', 'default', 'ipad_129', 'ipad_10')
  );