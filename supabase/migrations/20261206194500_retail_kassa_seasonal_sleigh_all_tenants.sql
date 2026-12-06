-- Kerstslee standaard aan voor alle kassa's (horeca + retail); uitzetten met false.
ALTER TABLE public.tenant_settings
  ALTER COLUMN retail_kassa_seasonal_sleigh_enabled SET DEFAULT true;

COMMENT ON COLUMN public.tenant_settings.retail_kassa_seasonal_sleigh_enabled IS
  'Horeca + retail kassa: kerstslee bij openen (tegels). true = aan (default); false = uit.';

UPDATE public.tenant_settings
SET retail_kassa_seasonal_sleigh_enabled = true
WHERE retail_kassa_seasonal_sleigh_enabled = false;