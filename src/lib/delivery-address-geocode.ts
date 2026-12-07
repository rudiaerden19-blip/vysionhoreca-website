const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'
const USER_AGENT = 'VysionHorecaWebshop/1.0 (+https://vysionhoreca.be; delivery-radius)'

const geocodeCache = new Map<string, { lat: number; lon: number } | null>()
const MAX_CACHE = 800

let lastNominatimAt = 0

async function waitNominatimSlot(): Promise<void> {
  const minGapMs = 1100
  const now = Date.now()
  const wait = Math.max(0, minGapMs - (now - lastNominatimAt))
  if (wait > 0) await new Promise((r) => setTimeout(r, wait))
  lastNominatimAt = Date.now()
}

function cacheKey(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, ' ')
}

/** Server-side only — OpenStreetMap Nominatim (rate-limited, cached). */
export async function geocodeDeliveryAddress(query: string): Promise<{ lat: number; lon: number } | null> {
  const normalized = cacheKey(query)
  if (!normalized) return null
  if (geocodeCache.has(normalized)) {
    return geocodeCache.get(normalized) ?? null
  }

  await waitNominatimSlot()

  const url = new URL(NOMINATIM_URL)
  url.searchParams.set('q', query.trim())
  url.searchParams.set('format', 'json')
  url.searchParams.set('limit', '1')

  let coords: { lat: number; lon: number } | null = null
  try {
    const res = await fetch(url.toString(), {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      cache: 'no-store',
    })
    if (!res.ok) {
      geocodeCache.set(normalized, null)
      return null
    }
    const rows = (await res.json()) as Array<{ lat?: string; lon?: string }>
    const hit = rows[0]
    const lat = hit?.lat != null ? Number(hit.lat) : NaN
    const lon = hit?.lon != null ? Number(hit.lon) : NaN
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      coords = { lat, lon }
    }
  } catch {
    coords = null
  }

  if (geocodeCache.size >= MAX_CACHE) {
    const first = geocodeCache.keys().next().value
    if (first) geocodeCache.delete(first)
  }
  geocodeCache.set(normalized, coords)
  return coords
}