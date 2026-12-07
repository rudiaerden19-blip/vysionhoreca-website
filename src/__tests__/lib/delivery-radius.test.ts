import {
  haversineDistanceKm,
  isWithinDeliveryRadiusKm,
  formatDeliveryAddressParts,
} from '@/lib/delivery-radius'

describe('haversineDistanceKm', () => {
  it('returns ~0 for identical points', () => {
    expect(haversineDistanceKm(50.85, 4.35, 50.85, 4.35)).toBeCloseTo(0, 2)
  })

  it('measures Brussels to Leuven ~25–30 km', () => {
    const km = haversineDistanceKm(50.8466, 4.3528, 50.8798, 4.7005)
    expect(km).toBeGreaterThan(24)
    expect(km).toBeLessThan(32)
  })
})

describe('isWithinDeliveryRadiusKm', () => {
  it('allows when distance is within radius', () => {
    expect(isWithinDeliveryRadiusKm(4.9, 5)).toBe(true)
    expect(isWithinDeliveryRadiusKm(5, 5)).toBe(true)
  })

  it('rejects beyond radius', () => {
    expect(isWithinDeliveryRadiusKm(15, 5)).toBe(false)
  })

  it('rejects when radius is zero', () => {
    expect(isWithinDeliveryRadiusKm(0.1, 0)).toBe(false)
  })
})

describe('formatDeliveryAddressParts', () => {
  it('includes country', () => {
    expect(
      formatDeliveryAddressParts({
        address: 'Kerkstraat 1',
        postal_code: '2000',
        city: 'Antwerpen',
        country: 'België',
      }),
    ).toBe('Kerkstraat 1, 2000, Antwerpen, België')
  })
})