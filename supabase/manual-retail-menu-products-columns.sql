-- Supabase SQL Editor — alle tenants, veilig herhaalbaar.
-- Na uitvoeren: API-schema-cache verversen (Settings → API → Reload).

ALTER TABLE public.menu_products
  ADD COLUMN IF NOT EXISTS retail_promo_buy INTEGER;

ALTER TABLE public.menu_products
  ADD COLUMN IF NOT EXISTS retail_promo_free INTEGER;

ALTER TABLE public.menu_products
  ADD COLUMN IF NOT EXISTS retail_promo_from DATE;

ALTER TABLE public.menu_products
  ADD COLUMN IF NOT EXISTS retail_promo_until DATE;

ALTER TABLE public.menu_products
  ADD COLUMN IF NOT EXISTS retail_promo_partner_id UUID;

ALTER TABLE public.menu_products
  DROP CONSTRAINT IF EXISTS menu_products_retail_promo_check;

ALTER TABLE public.menu_products
  ADD CONSTRAINT menu_products_retail_promo_check
  CHECK (
    (retail_promo_buy IS NULL AND retail_promo_free IS NULL)
    OR (
      retail_promo_buy >= 1
      AND retail_promo_buy <= 99
      AND retail_promo_free >= 1
      AND retail_promo_free <= 99
    )
  );

ALTER TABLE public.menu_products
  DROP CONSTRAINT IF EXISTS menu_products_retail_sale_unit_check;

ALTER TABLE public.menu_products
  ADD CONSTRAINT menu_products_retail_sale_unit_check
  CHECK (
    retail_sale_unit IS NULL
    OR retail_sale_unit IN ('stuk', 'doos', 'bak', 'pallet', 'kg')
  );

ALTER TABLE public.menu_products
  ADD COLUMN IF NOT EXISTS retail_kg_nav TEXT;

ALTER TABLE public.menu_products
  DROP CONSTRAINT IF EXISTS menu_products_retail_kg_nav_check;

ALTER TABLE public.menu_products
  ADD CONSTRAINT menu_products_retail_kg_nav_check
  CHECK (
    retail_kg_nav IS NULL
    OR retail_kg_nav IN ('groente', 'vis', 'diepvries', 'snacks_diepvries')
  );

UPDATE public.menu_products
SET retail_kg_nav = 'groente'
WHERE retail_sale_unit = 'kg'
  AND (retail_kg_nav IS NULL OR retail_kg_nav = '');