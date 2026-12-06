-- Supabase SQL Editor — kolom + rollout alle tenants. Daarna API schema reload indien nodig.

ALTER TABLE public.tenant_settings
  ADD COLUMN IF NOT EXISTS retail_kassa_seasonal_sleigh_enabled BOOLEAN NOT NULL DEFAULT true;

COMMENT ON COLUMN public.tenant_settings.retail_kassa_seasonal_sleigh_enabled IS
  'Retail POS: kerstslee bij openen (tegels). true = aan (default); false = expliciet uit.';

UPDATE public.tenant_settings
SET retail_kassa_seasonal_sleigh_enabled = true
WHERE retail_kassa_seasonal_sleigh_enabled = false;

-- Uitzetten voor één zaak:
-- UPDATE public.tenant_settings SET retail_kassa_seasonal_sleigh_enabled = false WHERE tenant_slug = '…';