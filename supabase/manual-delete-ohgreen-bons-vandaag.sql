-- =============================================================================
-- Oh Green — ALLE bonnen van VANDAAG (kalenderdag Europe/Brussels) verwijderen
-- + z_reports voor die dag herbouwen.
-- Supabase SQL Editor · service role · Run without RLS
-- Eerst CONTROLE, dan UITVOEREN.
-- =============================================================================

-- ── CONTROLE ──
SELECT (now() AT TIME ZONE 'Europe/Brussels')::date AS vandaag_brussels;

SELECT id, order_number, status, total,
       created_at AT TIME ZONE 'Europe/Brussels' AS created_brussels
FROM orders o
WHERE o.tenant_slug = 'ohgreen'
  AND o.created_at >= (((now() AT TIME ZONE 'Europe/Brussels')::date - 1)::timestamp + TIME '23:00:00') AT TIME ZONE 'UTC'
  AND o.created_at <= ((now() AT TIME ZONE 'Europe/Brussels')::date::timestamp + TIME '22:59:59.999') AT TIME ZONE 'UTC'
ORDER BY created_at;

-- =============================================================================
-- UITVOEREN
-- =============================================================================

BEGIN;

CREATE TEMP TABLE tmp_oh_vandaag ON COMMIT DROP AS
SELECT o.id
FROM orders o
WHERE o.tenant_slug = 'ohgreen'
  AND o.created_at >= (((now() AT TIME ZONE 'Europe/Brussels')::date - 1)::timestamp + TIME '23:00:00') AT TIME ZONE 'UTC'
  AND o.created_at <= ((now() AT TIME ZONE 'Europe/Brussels')::date::timestamp + TIME '22:59:59.999') AT TIME ZONE 'UTC';

DELETE FROM order_items WHERE order_id IN (SELECT id FROM tmp_oh_vandaag);
DELETE FROM orders WHERE id IN (SELECT id FROM tmp_oh_vandaag);

-- z_report vandaag (kalender report_date = brussels vandaag)
INSERT INTO z_reports (
  tenant_slug,
  report_date,
  order_count,
  subtotal,
  tax_low,
  tax_mid,
  tax_high,
  total,
  cash_payments,
  card_payments,
  online_payments,
  order_ids,
  generated_at,
  btw_percentage,
  business_name,
  business_address,
  btw_number
)
SELECT
  'ohgreen',
  (now() AT TIME ZONE 'Europe/Brussels')::date,
  count(o.id)::int,
  coalesce(round(sum(o.total)::numeric, 2), 0),
  0, 0, 0,
  coalesce(round(sum(o.total)::numeric, 2), 0),
  coalesce(round(sum(
    CASE
      WHEN lower(coalesce(o.payment_method, '')) IN ('cash', 'contant')
      THEN coalesce(o.payment_split_cash, o.total)
      WHEN lower(coalesce(o.payment_method, '')) = 'split'
      THEN coalesce(o.payment_split_cash, 0)
      ELSE 0
    END
  )::numeric, 2), 0),
  coalesce(round(sum(
    CASE
      WHEN lower(coalesce(o.payment_method, '')) IN ('card', 'pin', 'kaart')
      THEN coalesce(o.payment_split_card, o.total)
      WHEN lower(coalesce(o.payment_method, '')) = 'split'
      THEN coalesce(o.payment_split_card, 0)
      ELSE 0
    END
  )::numeric, 2), 0),
  coalesce(round(sum(
    CASE
      WHEN lower(coalesce(o.payment_method, '')) NOT IN ('cash', 'contant', 'card', 'pin', 'kaart', 'split')
      THEN o.total ELSE 0
    END
  )::numeric, 2), 0),
  coalesce(array_agg(o.id) FILTER (WHERE o.id IS NOT NULL), '{}'),
  now(),
  coalesce(ts.btw_percentage, 6),
  ts.business_name,
  ts.address,
  ts.btw_number
FROM tenant_settings ts
LEFT JOIN orders o
  ON o.tenant_slug = 'ohgreen'
 AND o.created_at >= (((now() AT TIME ZONE 'Europe/Brussels')::date - 1)::timestamp + TIME '23:00:00') AT TIME ZONE 'UTC'
 AND o.created_at <= ((now() AT TIME ZONE 'Europe/Brussels')::date::timestamp + TIME '22:59:59.999') AT TIME ZONE 'UTC'
 AND lower(coalesce(o.status, '')) NOT IN ('cancelled', 'rejected')
 AND (
   (
     lower(coalesce(o.order_type, '')) IN ('dine_in', 'takeaway', 'delivery')
     AND lower(coalesce(o.payment_status, '')) = 'paid'
   )
   OR (
     lower(coalesce(o.order_type, '')) NOT IN ('dine_in', 'takeaway', 'delivery')
     AND (
       lower(coalesce(o.status, '')) IN ('confirmed', 'preparing', 'ready', 'completed', 'delivered')
       OR lower(coalesce(o.payment_status, '')) = 'paid'
     )
   )
 )
WHERE ts.tenant_slug = 'ohgreen'
GROUP BY ts.btw_percentage, ts.business_name, ts.address, ts.btw_number
ON CONFLICT (tenant_slug, report_date) DO UPDATE SET
  order_count = EXCLUDED.order_count,
  subtotal = EXCLUDED.subtotal,
  total = EXCLUDED.total,
  cash_payments = EXCLUDED.cash_payments,
  card_payments = EXCLUDED.card_payments,
  online_payments = EXCLUDED.online_payments,
  order_ids = EXCLUDED.order_ids,
  generated_at = now();

SELECT report_date, order_count, total
FROM z_reports
WHERE tenant_slug = 'ohgreen'
  AND report_date = (now() AT TIME ZONE 'Europe/Brussels')::date;

COMMIT;