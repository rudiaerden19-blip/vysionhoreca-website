-- Verkoop/marge-module verwijderd: retail_margin_btw_percentage niet meer gebruikt.
ALTER TABLE public.menu_products
  DROP CONSTRAINT IF EXISTS menu_products_retail_margin_btw_check;

ALTER TABLE public.menu_products
  DROP COLUMN IF EXISTS retail_margin_btw_percentage;