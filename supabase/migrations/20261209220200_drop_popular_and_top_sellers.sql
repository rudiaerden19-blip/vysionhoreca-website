-- Populaire items / bestsellers verwijderd uit de app.

ALTER TABLE public.menu_products DROP COLUMN IF EXISTS is_popular;

ALTER TABLE public.tenant_settings
  DROP COLUMN IF EXISTS top_seller_1,
  DROP COLUMN IF EXISTS top_seller_2,
  DROP COLUMN IF EXISTS top_seller_3;