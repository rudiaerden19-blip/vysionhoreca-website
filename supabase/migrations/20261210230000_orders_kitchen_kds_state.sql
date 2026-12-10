-- Keukenscherm (KDS): vinkjes per regel + «Start»-status tussen meerdere displays syncen.
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS kitchen_kds_state JSONB;

COMMENT ON COLUMN public.orders.kitchen_kds_state IS
  'Ephemeral KDS UI: {"started":boolean,"madeLineKeys":["i:0",...]} — gedeeld tussen keukenschermen per tenant.';