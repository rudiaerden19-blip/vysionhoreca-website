ALTER TABLE public.menu_products
  DROP CONSTRAINT IF EXISTS menu_products_retail_kg_nav_check;

ALTER TABLE public.menu_products
  ADD CONSTRAINT menu_products_retail_kg_nav_check
  CHECK (
    retail_kg_nav IS NULL
    OR retail_kg_nav IN ('groente', 'vis', 'diepvries', 'snacks_diepvries')
  );