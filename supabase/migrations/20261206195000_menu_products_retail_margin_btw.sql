-- Retail verkooprapport: BTW-keuze per product voor marge/winst (niet kassa-BTW).

ALTER TABLE public.menu_products
  ADD COLUMN IF NOT EXISTS retail_margin_btw_percentage SMALLINT;

COMMENT ON COLUMN public.menu_products.retail_margin_btw_percentage IS
  'Retail verkoop/marge-rapport: 0/6/12/21; null = categorie of 21%.';

ALTER TABLE public.menu_products
  DROP CONSTRAINT IF EXISTS menu_products_retail_margin_btw_check;

ALTER TABLE public.menu_products
  ADD CONSTRAINT menu_products_retail_margin_btw_check
  CHECK (
    retail_margin_btw_percentage IS NULL
    OR retail_margin_btw_percentage IN (0, 6, 12, 21)
  );