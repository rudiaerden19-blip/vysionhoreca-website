import { isRetailKassaLoginNextPath } from '@/lib/retail-kassa-login-osk'

describe('retail-kassa-login-osk', () => {
  it('retail-kassa next activeert login-OSK', () => {
    expect(isRetailKassaLoginNextPath('/shop/mirams-market/admin/retail-kassa')).toBe(true)
    expect(
      isRetailKassaLoginNextPath(
        encodeURIComponent('/shop/mirams-market/admin/retail-kassa'),
      ),
    ).toBe(true)
  })

  it('subdomein next /admin/retail-kassa telt mee', () => {
    expect(isRetailKassaLoginNextPath('/admin/retail-kassa')).toBe(true)
  })

  it('horeca-kassa en andere paden niet', () => {
    expect(isRetailKassaLoginNextPath('/shop/demo-frituur/admin/kassa')).toBe(false)
    expect(isRetailKassaLoginNextPath('/shop/demo-frituur/admin')).toBe(false)
    expect(isRetailKassaLoginNextPath(null)).toBe(false)
    expect(isRetailKassaLoginNextPath('')).toBe(false)
  })
})