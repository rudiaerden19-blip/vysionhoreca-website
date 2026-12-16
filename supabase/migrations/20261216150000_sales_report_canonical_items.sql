-- Verkooprapport: één canoniek items-pad (normalize + regeltotaal) voor slim_page én product-aggregatie.

CREATE OR REPLACE FUNCTION public.sales_report_normalize_order_items(p_items jsonb)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_items IS NULL THEN '[]'::jsonb
    WHEN jsonb_typeof(p_items) = 'array' THEN p_items
    WHEN jsonb_typeof(p_items) = 'string' THEN
      COALESCE(
        (
          SELECT CASE
            WHEN jsonb_typeof(parsed) = 'array' THEN parsed
            ELSE '[]'::jsonb
          END
          FROM (SELECT (p_items #>> '{}')::jsonb AS parsed) s
        ),
        '[]'::jsonb
      )
    ELSE '[]'::jsonb
  END;
$$;

CREATE OR REPLACE FUNCTION public.sales_report_order_line_gross_incl(elem jsonb)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT round(COALESCE(
    NULLIF(NULLIF(elem->>'line_total', ''), '')::numeric,
    NULLIF(NULLIF(elem->>'total_price', ''), '')::numeric,
    CASE
      WHEN elem ? 'product' AND jsonb_typeof(elem->'product') = 'object' THEN
        (
          COALESCE(NULLIF(elem->'product'->>'price', ''), '0')::numeric
          + COALESCE((
              SELECT sum(COALESCE(NULLIF(x->>'price', ''), '0')::numeric)
              FROM jsonb_array_elements(COALESCE(elem->'choices', '[]'::jsonb)) AS x
            ), 0::numeric)
        )
        * GREATEST(COALESCE(NULLIF(NULLIF(elem->>'quantity', ''), '')::numeric, 1), 1)
      ELSE
        (
          COALESCE(
            NULLIF(NULLIF(elem->>'unit_price', ''), '')::numeric,
            NULLIF(NULLIF(elem->>'price', ''), '')::numeric,
            0::numeric
          )
          + COALESCE((
              SELECT sum(COALESCE(NULLIF(x->>'price', ''), '0')::numeric)
              FROM jsonb_array_elements(COALESCE(elem->'options', '[]'::jsonb)) AS x
            ), 0::numeric)
        )
        * GREATEST(COALESCE(NULLIF(NULLIF(elem->>'quantity', ''), '')::numeric, 1), 1)
    END,
    0::numeric
  )::numeric, 2);
$$;

CREATE OR REPLACE FUNCTION public.sales_report_orders_slim_page(
  p_tenant_slug text,
  p_start timestamptz,
  p_end timestamptz,
  p_limit int DEFAULT 1000,
  p_offset int DEFAULT 0
)
RETURNS TABLE (order_row jsonb)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'id', o.id,
    'total', o.total,
    'order_type', o.order_type,
    'status', o.status,
    'payment_status', o.payment_status,
    'payment_method', o.payment_method,
    'payment_split_cash', o.payment_split_cash,
    'payment_split_card', o.payment_split_card,
    'created_at', o.created_at,
    'kassa_staff_id', o.kassa_staff_id,
    'items', public.sales_report_normalize_order_items(o.items)
  ) AS order_row
  FROM orders o
  WHERE o.tenant_slug = p_tenant_slug
    AND o.created_at >= p_start
    AND o.created_at <= p_end
    AND lower(o.status::text) NOT IN ('cancelled', 'rejected')
  ORDER BY o.created_at ASC, o.id ASC
  LIMIT greatest(1, least(p_limit, 1000))
  OFFSET greatest(0, p_offset);
$$;

CREATE OR REPLACE FUNCTION public.sales_report_products_aggregate(
  p_tenant_slug text,
  p_start timestamptz,
  p_end timestamptz,
  p_vat_filter text DEFAULT 'all',
  p_default_btw numeric DEFAULT 6
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH base_orders AS (
    SELECT o.id, o.total, o.payment_method, o.payment_split_cash, o.payment_split_card
    FROM orders o
    WHERE o.tenant_slug = p_tenant_slug
      AND o.created_at >= p_start
      AND o.created_at <= p_end
      AND lower(o.status::text) NOT IN ('cancelled', 'rejected')
  ),
  line_items AS (
    SELECT
      o.id AS order_id,
      COALESCE(NULLIF(elem->>'product_id', ''), NULLIF(elem->>'productId', '')) AS product_id,
      COALESCE(
        NULLIF(elem->>'name', ''),
        NULLIF(elem->>'product_name', ''),
        NULLIF(elem->'product'->>'name', ''),
        'Onbekend product'
      ) AS item_name,
      GREATEST(
        COALESCE(NULLIF(NULLIF(elem->>'quantity', ''), '')::numeric, 1),
        0
      ) AS qty,
      public.sales_report_order_line_gross_incl(elem) AS gross_incl,
      COALESCE(
        NULLIF(NULLIF(elem->>'btw_percentage', ''), '')::numeric,
        p_default_btw
      ) AS vat_rate
    FROM orders o
    CROSS JOIN LATERAL jsonb_array_elements(public.sales_report_normalize_order_items(o.items)) AS elem
    WHERE o.tenant_slug = p_tenant_slug
      AND o.created_at >= p_start
      AND o.created_at <= p_end
      AND lower(o.status::text) NOT IN ('cancelled', 'rejected')
  ),
  lines_positive AS (
    SELECT * FROM line_items WHERE gross_incl > 0
  ),
  vat_agg AS (
    SELECT
      vat_rate,
      sum(gross_incl) AS gross_incl,
      sum(gross_incl / (1 + vat_rate / 100.0)) AS net_excl,
      sum(qty) AS quantity
    FROM lines_positive
    GROUP BY vat_rate
  ),
  lines_for_products AS (
    SELECT *
    FROM lines_positive
    WHERE
      p_vat_filter = 'all'
      OR (p_vat_filter = '19' AND vat_rate IN (19, 21))
      OR vat_rate::text = p_vat_filter
  ),
  product_agg AS (
    SELECT
      product_id,
      item_name,
      sum(qty) AS quantity,
      round(sum(gross_incl)::numeric, 2) AS gross_incl,
      round(sum(gross_incl / (1 + vat_rate / 100.0))::numeric, 2) AS net_excl,
      count(DISTINCT order_id) AS order_count
    FROM lines_for_products
    GROUP BY product_id, item_name
  ),
  pay AS (
    SELECT
      CASE
        WHEN lower(coalesce(payment_method, '')) = 'split' THEN 'split'
        WHEN lower(coalesce(payment_method, '')) IN ('contant', 'cash') THEN 'cash'
        WHEN lower(coalesce(payment_method, '')) IN ('pin', 'kaart', 'card') THEN 'card'
        WHEN coalesce(payment_method, '') = '' THEN 'unknown'
        ELSE lower(payment_method)
      END AS pay_key,
      sum(
        CASE
          WHEN lower(coalesce(payment_method, '')) = 'split' THEN 0
          ELSE GREATEST(coalesce(total, 0), 0)
        END
      ) AS amount_incl,
      count(*) FILTER (
        WHERE lower(coalesce(payment_method, '')) <> 'split'
          AND GREATEST(coalesce(total, 0), 0) > 0
      ) AS order_count
    FROM base_orders
    WHERE GREATEST(coalesce(total, 0), 0) > 0
    GROUP BY 1
  ),
  pay_split_cash AS (
    SELECT
      'cash' AS pay_key,
      round(sum(GREATEST(coalesce(payment_split_cash, 0), 0))::numeric, 2) AS amount_incl,
      count(*) FILTER (WHERE GREATEST(coalesce(payment_split_cash, 0), 0) > 0) AS order_count
    FROM base_orders
    WHERE lower(coalesce(payment_method, '')) = 'split'
  ),
  pay_split_card AS (
    SELECT
      'card' AS pay_key,
      round(sum(GREATEST(coalesce(payment_split_card, 0), 0))::numeric, 2) AS amount_incl,
      count(*) FILTER (WHERE GREATEST(coalesce(payment_split_card, 0), 0) > 0) AS order_count
    FROM base_orders
    WHERE lower(coalesce(payment_method, '')) = 'split'
  ),
  pay_merged AS (
    SELECT pay_key, sum(amount_incl) AS amount_incl, sum(order_count) AS order_count
    FROM (
      SELECT * FROM pay WHERE pay_key <> 'split'
      UNION ALL
      SELECT * FROM pay_split_cash
      UNION ALL
      SELECT * FROM pay_split_card
    ) u
    GROUP BY pay_key
  )
  SELECT jsonb_build_object(
    'products',
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'product_id', product_id,
            'item_name', item_name,
            'quantity', quantity,
            'gross_incl', gross_incl,
            'net_excl', net_excl,
            'order_count', order_count
          )
          ORDER BY gross_incl DESC
        )
        FROM product_agg
      ),
      '[]'::jsonb
    ),
    'vat_subtotals',
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'vat_rate', vat_rate,
            'gross_incl', round(gross_incl::numeric, 2),
            'net_excl', round(net_excl::numeric, 2),
            'quantity', quantity
          )
          ORDER BY vat_rate
        )
        FROM vat_agg
      ),
      '[]'::jsonb
    ),
    'payments',
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'pay_key', pay_key,
            'amount_incl', round(amount_incl::numeric, 2),
            'order_count', order_count
          )
        )
        FROM pay_merged
        WHERE amount_incl > 0
      ),
      '[]'::jsonb
    ),
    'order_count', (SELECT count(*)::int FROM base_orders WHERE GREATEST(coalesce(total, 0), 0) > 0),
    'total_gross', (SELECT round(coalesce(sum(gross_incl), 0)::numeric, 2) FROM lines_for_products),
    'total_net', (SELECT round(coalesce(sum(gross_incl / (1 + vat_rate / 100.0)), 0)::numeric, 2) FROM lines_for_products),
    'total_qty', (SELECT coalesce(sum(qty), 0)::numeric FROM lines_for_products)
  );
$$;

REVOKE ALL ON FUNCTION public.sales_report_normalize_order_items(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sales_report_normalize_order_items(jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.sales_report_order_line_gross_incl(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sales_report_order_line_gross_incl(jsonb) TO service_role;

REVOKE ALL ON FUNCTION public.sales_report_orders_slim_page(text, timestamptz, timestamptz, int, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sales_report_orders_slim_page(text, timestamptz, timestamptz, int, int) TO service_role;

REVOKE ALL ON FUNCTION public.sales_report_products_aggregate(text, timestamptz, timestamptz, text, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sales_report_products_aggregate(text, timestamptz, timestamptz, text, numeric) TO service_role;