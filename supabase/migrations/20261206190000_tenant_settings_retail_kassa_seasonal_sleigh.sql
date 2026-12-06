ALTER TABLE public.tenant_settings
  ADD COLUMN IF NOT EXISTS retail_kassa_seasonal_sleigh_enabled BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.tenant_settings.retail_kassa_seasonal_sleigh_enabled IS
  'Retail POS: kerstslee één keer per kassa-open (tegels); pointer-events none.';

-- Pilot: Mirams Market winkelkassa
UPDATE public.tenant_settings
SET retail_kassa_seasonal_sleigh_enabled = true
WHERE tenant_slug IN ('mariamsmarket', 'mariams-market', 'mirams-market');