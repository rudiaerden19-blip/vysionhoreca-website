/** Breedste venster dat beide periodes dekt (voor één order-fetch). */
export function unionUtcRanges(
  a: { startUTC: string; endUTC: string },
  b: { startUTC: string; endUTC: string },
): { startUTC: string; endUTC: string } {
  return {
    startUTC: a.startUTC < b.startUTC ? a.startUTC : b.startUTC,
    endUTC: a.endUTC > b.endUTC ? a.endUTC : b.endUTC,
  }
}

/** Of panel-venster binnen al geladen dashboard-venster valt (UTC-strings ISO). */
export function utcRangeCovers(
  inner: { startUTC: string; endUTC: string },
  outer: { startUTC: string; endUTC: string },
): boolean {
  return inner.startUTC >= outer.startUTC && inner.endUTC <= outer.endUTC
}

export function filterOrdersInCreatedAtRange<T extends { created_at?: string | null }>(
  orders: T[],
  startUTC: string,
  endUTC: string,
): T[] {
  const startMs = new Date(startUTC).getTime()
  const endMs = new Date(endUTC).getTime()
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return orders
  return orders.filter((o) => {
    const c = o.created_at
    if (!c) return false
    const ms = new Date(c).getTime()
    return Number.isFinite(ms) && ms >= startMs && ms <= endMs
  })
}