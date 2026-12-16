/**
 * Canonieke parsing van orders.items (jsonb in DB).
 * Zelfde regels als public.sales_report_normalize_order_items in Supabase.
 */

export function parseOrderItemsFromStorage(raw: unknown): unknown[] {
  if (raw == null) return []
  if (Array.isArray(raw)) return raw
  if (typeof raw === 'string') {
    try {
      let p: unknown = JSON.parse(raw)
      if (typeof p === 'string') {
        p = JSON.parse(p)
      }
      return Array.isArray(p) ? p : []
    } catch {
      return []
    }
  }
  return []
}

/** Zet items op een order-object om naar een array (mutatie). */
export function hydrateOrderItemsField(order: Record<string, unknown>): void {
  order.items = parseOrderItemsFromStorage(order.items)
}