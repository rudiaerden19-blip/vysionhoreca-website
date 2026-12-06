-- Supabase SQL Editor — kolom + Mirams pilot. Daarna API schema reload indien nodig.

ALTER TABLE public.tenant_settings
  ADD COLUMN IF NOT EXISTS retail_kassa_seasonal_sleigh_enabled BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.tenant_settings.retail_kassa_seasonal_sleigh_enabled IS
  'Retail POS: kerstslee 1 min na openen, daarna elk 10 min; default uit.';

UPDATE public.tenant_settings
SET retail_kassa_seasonal_sleigh_enabled = true
WHERE tenant_slug = 'mirams-market';