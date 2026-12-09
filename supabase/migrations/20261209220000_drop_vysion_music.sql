-- Vysion Music product verwijderd — playlist-tabellen en Soundtrack-kolommen opruimen.

DROP TABLE IF EXISTS public.vysion_music_playlist_tracks;
DROP TABLE IF EXISTS public.vysion_music_playlists;

ALTER TABLE public.tenant_settings
  DROP COLUMN IF EXISTS soundtrack_sound_zone_id;

ALTER TABLE public.tenant_settings
  DROP COLUMN IF EXISTS soundtrack_zone_name;