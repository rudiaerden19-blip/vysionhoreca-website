/** Great-circle distance between two WGS84 points, in kilometres. */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const r = 6371
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function formatDeliveryAddressParts(parts: {
  address?: string | null
  postal_code?: string | null
  city?: string | null
  country?: string | null
}): string {
  const line = [parts.address, parts.postal_code, parts.city].filter(Boolean).join(', ')
  const country = (parts.country || 'België').trim()
  if (!line) return ''
  return `${line}, ${country}`
}

/** Inclusive upper bound: distance must be <= radiusKm (with 50 m tolerance for geocode noise). */
export function isWithinDeliveryRadiusKm(distanceKm: number, radiusKm: number): boolean {
  if (!Number.isFinite(distanceKm) || !Number.isFinite(radiusKm)) return false
  if (radiusKm <= 0) return false
  return distanceKm <= radiusKm + 0.05
}