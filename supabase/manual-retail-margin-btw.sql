-- Supabase SQL Editor — retail marge op Rapporten → Verkoop (alle tenants)
-- Vervang eventueel tenant_slug in de controle onderaan.

-- Aankoopprijs (deels al uit retail_backoffice)
ALTER TABLE public.menu_products
  ADD COLUMN IF NOT EXISTS cost_price NUMERIC(12,2);

-- BTW per product voor marge/winst-rapport (niet hetzelfde als kassa-BTW bij verkoop)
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

-- Controle (pas tenant_slug aan):
-- SELECT id, name, price, cost_price, retail_margin_btw_percentage
-- FROM public.menu_products
-- WHERE tenant_slug = 'mirams-market'
-- ORDER BY name
-- LIMIT 20;