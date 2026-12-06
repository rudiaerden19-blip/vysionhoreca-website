-- Retail kassa: kg-producten op knop Groente of Vis (multi-tenant kolom op bestaande tabel).
ALTER TABLE public.menu_products
  ADD COLUMN IF NOT EXISTS retail_kg_nav TEXT;

ALTER TABLE public.menu_products
  DROP CONSTRAINT IF EXISTS menu_products_retail_kg_nav_check;

ALTER TABLE public.menu_products
  ADD CONSTRAINT menu_products_retail_kg_nav_check
  CHECK (
    retail_kg_nav IS NULL
    OR retail_kg_nav IN ('groente', 'vis')
  );

COMMENT ON COLUMN public.menu_products.retail_kg_nav IS 'Bij retail_sale_unit=kg: tonen onder kassa-knop groente of vis. NULL = groente (bestaande kg-producten).';

UPDATE public.menu_products
SET retail_kg_nav = 'groente'
WHERE retail_sale_unit = 'kg'
  AND (retail_kg_nav IS NULL OR retail_kg_nav = '');