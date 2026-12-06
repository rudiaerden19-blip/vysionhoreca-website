-- Diepvries: verpakking onder kassa-knop (retail_kg_nav = diepvries, geen kg).

ALTER TABLE public.menu_products
  DROP CONSTRAINT IF EXISTS menu_products_retail_kg_nav_check;

ALTER TABLE public.menu_products
  ADD CONSTRAINT menu_products_retail_kg_nav_check
  CHECK (
    retail_kg_nav IS NULL
    OR retail_kg_nav IN ('groente', 'vis', 'diepvries')
  );

COMMENT ON COLUMN public.menu_products.retail_kg_nav IS
  'Retail kassa: groente/vis bij kg; diepvries bij verpakking (retail_sale_unit != kg).';