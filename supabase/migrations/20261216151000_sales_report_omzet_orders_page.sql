-- Verkooprapport maand / omzet-dashboard: platte orderrijen zonder items-json.

CREATE OR REPLACE FUNCTION public.sales_report_omzet_orders_page(
  p_tenant_slug text,
  p_start timestamptz,
  p_end timestamptz,
  p_limit int DEFAULT 1000,
  p_offset int DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  order_number text,
  status text,
  payment_status text,
  payment_method text,
  payment_split_cash numeric,
  payment_split_card numeric,
  order_type text,
  total numeric,
  created_at timestamptz,
  customer_name text,
  customer_email text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    o.id,
    o.order_number::text,
    o.status::text,
    o.payment_status::text,
    o.payment_method::text,
    o.payment_split_cash,
    o.payment_split_card,
    o.order_type::text,
    o.total,
    o.created_at,
    o.customer_name::text,
    o.customer_email::text
  FROM orders o
  WHERE o.tenant_slug = p_tenant_slug
    AND o.created_at >= p_start
    AND o.created_at <= p_end
    AND lower(o.status::text) NOT IN ('cancelled', 'rejected')
  ORDER BY o.created_at ASC, o.id ASC
  LIMIT greatest(1, least(p_limit, 1000))
  OFFSET greatest(0, p_offset);
$$;

REVOKE ALL ON FUNCTION public.sales_report_omzet_orders_page(text, timestamptz, timestamptz, int, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sales_report_omzet_orders_page(text, timestamptz, timestamptz, int, int) TO service_role;