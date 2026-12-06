-- Supabase SQL Editor — retail marge op verkooprapport (alle tenants)

ALTER TABLE public.menu_products
  ADD COLUMN IF NOT EXISTS retail_margin_btw_percentage SMALLINT;

ALTER TABLE public.menu_products
  DROP CONSTRAINT IF EXISTS menu_products_retail_margin_btw_check;

ALTER TABLE public.menu_products
  ADD CONSTRAINT menu_products_retail_margin_btw_check
  CHECK (
    retail_margin_btw_percentage IS NULL
    OR retail_margin_btw_percentage IN (0, 6, 12, 21)
  );