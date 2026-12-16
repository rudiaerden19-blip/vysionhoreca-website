-- Verkooprapport: pagina bonnen met compacte items-json (minder bytes dan volledige orders.items).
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
    'items', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_strip_nulls(
            jsonb_build_object(
              'product_id', COALESCE(elem->>'product_id', elem->>'productId'),
              'productId', elem->>'productId',
              'name', COALESCE(elem->>'name', elem->>'product_name'),
              'product_name', elem->>'product_name',
              'quantity', elem->>'quantity',
              'total_price', COALESCE(elem->>'total_price', elem->>'line_total'),
              'line_total', elem->>'line_total',
              'btw_percentage', elem->>'btw_percentage',
              'options', elem->'options',
              'choices', elem->'choices',
              'product', CASE
                WHEN elem ? 'product' THEN jsonb_build_object(
                  'id', elem->'product'->'id',
                  'name', elem->'product'->'name',
                  'price', elem->'product'->'price'
                )
                ELSE NULL
              END
            )
          )
        )
        FROM jsonb_array_elements(COALESCE(o.items, '[]'::jsonb)) AS elem
      ),
      '[]'::jsonb
    )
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

REVOKE ALL ON FUNCTION public.sales_report_orders_slim_page(text, timestamptz, timestamptz, int, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sales_report_orders_slim_page(text, timestamptz, timestamptz, int, int) TO service_role;