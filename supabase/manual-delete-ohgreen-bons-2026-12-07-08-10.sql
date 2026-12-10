-- =============================================================================
-- Oh Green — bonnen verwijderen (ALLEEN tenant ohgreen)
--
-- Verwijdert:
--   • alle bonnen op kalenderdag 07/12/2026, 08/12/2026 en 10/12/2026 (Europe/Brussels)
--   • plus bonnummers: 1746, 1826, 1830, 1832, 1834, 1841, 1852, 1856,
--     1873, 1876, 1895 (ook als die op een andere dag vallen)
--
-- Daarna: z_reports herbouwen voor 07, 08, 10 en extra dagen waar bonnen uit de lijst
-- op stonden. Kasboek-orderregels vallen weg via ON DELETE CASCADE op orders.
-- Omzet in admin = orders → na DELETE automatisch lager.
--
-- Draai in Supabase SQL Editor (service role).
-- Eerst alles tot en met «CONTROLE» — dan pas UITVOEREN-blok.
-- Na COMMIT: admin → Z-rapport → per getroffen dag → «Vernieuwen» (BTW/hash).
-- =============================================================================

-- ── STAP 0: juiste tenant ──
SELECT tenant_slug, business_name, btw_number
FROM tenant_settings
WHERE tenant_slug IN ('ohgreen', 'oh-green')
   OR business_name ILIKE '%oh green%'
ORDER BY tenant_slug;

-- Vast slug voor dit script (compact = ohgreen):
-- \set tenant 'ohgreen'  -- niet in alle SQL editors; gebruik literal hieronder

-- ── STAP 1: PREVIEW — welke orders worden geraakt? ──
WITH bounds AS (
  SELECT
    '2026-12-07'::date AS d,
    timestamptz '2026-12-06 23:00:00+00' AS start_utc,
    timestamptz '2026-12-07 22:59:59.999+00' AS end_utc
  UNION ALL
  SELECT
    '2026-12-08'::date,
    timestamptz '2026-12-07 23:00:00+00',
    timestamptz '2026-12-08 22:59:59.999+00'
  UNION ALL
  SELECT
    '2026-12-10'::date,
    timestamptz '2026-12-09 23:00:00+00',
    timestamptz '2026-12-10 22:59:59.999+00'
),
marked AS (
  SELECT o.id, o.order_number, o.status, o.payment_status, o.order_type, o.total, o.created_at,
         (o.created_at AT TIME ZONE 'Europe/Brussels')::date AS brussels_day,
         CASE
           WHEN EXISTS (
             SELECT 1 FROM bounds b
             WHERE o.created_at >= b.start_utc AND o.created_at <= b.end_utc
           ) THEN 'kalenderdag'
           ELSE 'bonnummer'
         END AS delete_reason
  FROM orders o
  WHERE o.tenant_slug = 'ohgreen'
    AND (
      EXISTS (
        SELECT 1 FROM bounds b
        WHERE o.created_at >= b.start_utc AND o.created_at <= b.end_utc
      )
      OR o.order_number IN (
        1746, 1826, 1830, 1832, 1834, 1841, 1852, 1856, 1873, 1876, 1895
      )
    )
)
SELECT delete_reason, brussels_day, order_number, status, payment_status, total,
       created_at AT TIME ZONE 'Europe/Brussels' AS created_brussels, id
FROM marked
ORDER BY created_at, order_number;

SELECT COUNT(*) AS orders_to_delete, COALESCE(SUM(total), 0) AS total_eur
FROM (
  SELECT o.id, o.total
  FROM orders o
  WHERE o.tenant_slug = 'ohgreen'
    AND (
      (o.created_at >= timestamptz '2026-12-06 23:00:00+00'
       AND o.created_at <= timestamptz '2026-12-07 22:59:59.999+00')
      OR (o.created_at >= timestamptz '2026-12-07 23:00:00+00'
          AND o.created_at <= timestamptz '2026-12-08 22:59:59.999+00')
      OR (o.created_at >= timestamptz '2026-12-09 23:00:00+00'
          AND o.created_at <= timestamptz '2026-12-10 22:59:59.999+00')
      OR o.order_number IN (
        1746, 1826, 1830, 1832, 1834, 1841, 1852, 1856, 1873, 1876, 1895
      )
    )
) x;

-- Z-rapportdagen die waarschijnlijk aanpassing nodig hebben
SELECT DISTINCT
  (o.created_at AT TIME ZONE 'Europe/Brussels')::date AS brussels_day,
  z.report_date AS z_report_date,
  z.order_count,
  z.total AS z_total
FROM orders o
LEFT JOIN z_reports z
  ON z.tenant_slug = 'ohgreen'
 AND z.report_date = (o.created_at AT TIME ZONE 'Europe/Brussels')::date
WHERE o.tenant_slug = 'ohgreen'
  AND (
    (o.created_at >= timestamptz '2026-12-06 23:00:00+00'
     AND o.created_at <= timestamptz '2026-12-07 22:59:59.999+00')
    OR (o.created_at >= timestamptz '2026-12-07 23:00:00+00'
        AND o.created_at <= timestamptz '2026-12-08 22:59:59.999+00')
    OR (o.created_at >= timestamptz '2026-12-09 23:00:00+00'
        AND o.created_at <= timestamptz '2026-12-10 22:59:59.999+00')
    OR o.order_number IN (
      1746, 1826, 1830, 1832, 1834, 1841, 1852, 1856, 1873, 1876, 1895
    )
  )
ORDER BY 1;

-- =============================================================================
-- UITVOEREN — alleen na goede CONTROLE
-- =============================================================================

BEGIN;

CREATE TEMP TABLE tmp_ohgreen_delete_orders ON COMMIT DROP AS
SELECT o.id
FROM orders o
WHERE o.tenant_slug = 'ohgreen'
  AND (
    (o.created_at >= timestamptz '2026-12-06 23:00:00+00'
     AND o.created_at <= timestamptz '2026-12-07 22:59:59.999+00')
    OR (o.created_at >= timestamptz '2026-12-07 23:00:00+00'
        AND o.created_at <= timestamptz '2026-12-08 22:59:59.999+00')
    OR (o.created_at >= timestamptz '2026-12-09 23:00:00+00'
        AND o.created_at <= timestamptz '2026-12-10 22:59:59.999+00')
    OR o.order_number IN (
      1746, 1826, 1830, 1832, 1834, 1841, 1852, 1856, 1873, 1876, 1895
    )
  );

CREATE TEMP TABLE tmp_ohgreen_z_dates ON COMMIT DROP AS
SELECT DISTINCT (o.created_at AT TIME ZONE 'Europe/Brussels')::date AS report_date
FROM orders o
WHERE o.id IN (SELECT id FROM tmp_ohgreen_delete_orders)
UNION
SELECT DATE '2026-12-07'
UNION
SELECT DATE '2026-12-08'
UNION
SELECT DATE '2026-12-10';

DELETE FROM order_items
WHERE order_id IN (SELECT id FROM tmp_ohgreen_delete_orders);

DELETE FROM orders
WHERE id IN (SELECT id FROM tmp_ohgreen_delete_orders);

-- Controle: geen resterende targets
SELECT o.order_number, o.id
FROM orders o
WHERE o.tenant_slug = 'ohgreen'
  AND (
    o.order_number IN (
      1746, 1826, 1830, 1832, 1834, 1841, 1852, 1856, 1873, 1876, 1895
    )
    OR (
      o.created_at >= timestamptz '2026-12-06 23:00:00+00'
      AND o.created_at <= timestamptz '2026-12-10 22:59:59.999+00'
      AND (o.created_at AT TIME ZONE 'Europe/Brussels')::date IN (
        DATE '2026-12-07', DATE '2026-12-08', DATE '2026-12-10'
      )
    )
  );

-- z_reports herbouwen per getroffen report_date (kalender-UTC venster winter CET)
-- Zelfde omzetfilter als in manual-fix-blonkys (kassa + betaald / webshop-status).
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
  d.report_date,
  count(o.id)::int,
  coalesce(round(sum(o.total)::numeric, 2), 0),
  0,
  0,
  0,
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
      THEN o.total
      ELSE 0
    END
  )::numeric, 2), 0),
  coalesce(array_agg(o.id) FILTER (WHERE o.id IS NOT NULL), '{}'),
  now(),
  coalesce(ts.btw_percentage, 6),
  ts.business_name,
  ts.address,
  ts.btw_number
FROM tmp_ohgreen_z_dates d
LEFT JOIN orders o
  ON o.tenant_slug = 'ohgreen'
 AND o.created_at >= ((d.report_date - 1)::timestamp + TIME '23:00:00') AT TIME ZONE 'UTC'
 AND o.created_at <= (d.report_date::timestamp + TIME '22:59:59.999') AT TIME ZONE 'UTC'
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
LEFT JOIN tenant_settings ts ON ts.tenant_slug = 'ohgreen'
GROUP BY d.report_date, ts.btw_percentage, ts.business_name, ts.address, ts.btw_number
ON CONFLICT (tenant_slug, report_date) DO UPDATE SET
  order_count = EXCLUDED.order_count,
  subtotal = EXCLUDED.subtotal,
  total = EXCLUDED.total,
  cash_payments = EXCLUDED.cash_payments,
  card_payments = EXCLUDED.card_payments,
  online_payments = EXCLUDED.online_payments,
  order_ids = EXCLUDED.order_ids,
  generated_at = now();

SELECT report_date, order_count, total, cash_payments, card_payments
FROM z_reports
WHERE tenant_slug = 'ohgreen'
  AND report_date IN (SELECT report_date FROM tmp_ohgreen_z_dates)
ORDER BY report_date;

COMMIT;

-- Geen andere tenants. Daarna Z-rapport UI per dag «Vernieuwen» voor BTW/hash.