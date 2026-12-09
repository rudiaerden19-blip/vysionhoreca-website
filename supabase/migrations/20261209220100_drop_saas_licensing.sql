-- SaaS Stripe/subscriptions verwijderd uit de app; facturatie loopt buiten het platform.
-- Run op productie-Supabase na deploy.

DROP TABLE IF EXISTS public.subscriptions CASCADE;

ALTER TABLE public.tenant_settings
  DROP COLUMN IF EXISTS license_page_premium;