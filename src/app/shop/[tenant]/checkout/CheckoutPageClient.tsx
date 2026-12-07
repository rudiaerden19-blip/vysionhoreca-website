'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { isKioskSearchParams, kioskShopHref } from '@/lib/kiosk-mode'
import {
  getTenantSettings,
  getDeliverySettings,
  TenantSettings,
  DeliverySettings,
  getCustomer,
  getShopStatus,
  ShopStatus,
  getExceptionalClosings,
  ExceptionalClosing,
  getBelgiumDateString,
  addDaysToBelgiumYMD,
  isDateInExceptionalClosing,
} from '@/lib/admin-api'
import { supabase } from '@/lib/supabase'
import { useLanguage } from '@/i18n'
import {
  fetchWebshopBrowserSession,
  migrateLegacyWebshopLocalStorage,
  patchWebshopBrowserSession,
} from '@/lib/webshop-browser-session'
import { fetchPublicOnlineOrderingEnabled } from '@/lib/tenant-public-online-ordering'
import {
  isWebshopOnlinePaymentMethodId,
  webshopPaymentMethodsOffered,
} from '@/lib/webshop-online-payment'

interface CartItem {
  id: string
  name: string
  price: number
  quantity: number
  options?: { name: string; price: number }[]
  totalPrice: number
  image_url?: string
  notes?: string  // Voice order modifications like "zonder tomaat"
}

interface CustomerInfo {
  name: string
  email: string
  phone: string
  address: string
  postal_code: string
  city: string
  notes: string
}

export default function CheckoutPageClient({
  params,
  initialKiosk,
  shortKioskUrls,
}: {
  params: { tenant: string }
  initialKiosk: boolean
  shortKioskUrls: boolean
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const isKiosk = initialKiosk || isKioskSearchParams(searchParams)
  const shop = (key: Parameters<typeof kioskShopHref>[1]) =>
    kioskShopHref(params.tenant, key, { kiosk: isKiosk, shortUrls: shortKioskUrls })
  const { t } = useLanguage()
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [tenantSettings, setTenantSettings] = useState<TenantSettings | null>(null)
  const [deliverySettings, setDeliverySettings] = useState<DeliverySettings | null>(null)
  const [cart, setCart] = useState<CartItem[]>([])
  const [orderType, setOrderType] = useState<'pickup' |  'delivery'>('pickup')
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo>({
    name: '',
    email: '',
    phone: '',
    address: '',
    postal_code: '',
    city: '',
    notes: '',
  })
  const [promoCode, setPromoCode] = useState('')
  const [promoCodeDiscount, setPromoCodeDiscount] = useState(0)
  const [promoError, setPromoError] = useState('')
  const [autoPromoDiscount, setAutoPromoDiscount] = useState(0)
  const [orderSuccess, setOrderSuccess] = useState(false)
  const [orderNumber, setOrderNumber] = useState<number | null>(null)
  const [earnedPoints, setEarnedPoints] = useState(0)
  const [loggedInCustomerId, setLoggedInCustomerId] = useState<string | null>(null)
  const [shopStatus, setShopStatus] = useState<ShopStatus | null>(null)
  const [exceptionalClosings, setExceptionalClosings] = useState<ExceptionalClosing[]>([])
  const [enabledPaymentMethods, setEnabledPaymentMethods] = useState<string[]>(['cash'])
  const [stripeOnlineReady, setStripeOnlineReady] = useState(false)
  const [scheduledDate, setScheduledDate] = useState<string>('') // YYYY-MM-DD
  const [scheduledDateDisplay, setScheduledDateDisplay] = useState<string>('') // DD/MM/YYYY
  const [scheduledTime, setScheduledTime] = useState<string>('') // HH:MM
  const [whatsappPhone, setWhatsappPhone] = useState<string | null>(null) // Phone from WhatsApp link
  const [businessWhatsApp, setBusinessWhatsApp] = useState<string>('') // Business WhatsApp number
  const [deliveryRadiusStatus, setDeliveryRadiusStatus] = useState<
    'idle' | 'checking' | 'ok' | 'out' | 'error'
  >('idle')
  const [deliveryRadiusDistanceKm, setDeliveryRadiusDistanceKm] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchPublicOnlineOrderingEnabled(params.tenant).then((enabled) => {
      if (cancelled) return
      if (!enabled) router.replace(`/shop/${params.tenant}`)
    })
    return () => {
      cancelled = true
    }
  }, [params.tenant, router])

  const primaryColor = tenantSettings?.primary_color || '#FF6B35'
  
  // WhatsApp deep-link: ?wa= in URL of opgeslagen in browser-sessie (Supabase + cookie)
  useEffect(() => {
    if (typeof window === 'undefined') return

    const urlParams = new URLSearchParams(window.location.search)
    let waPhone = urlParams.get('wa')

    void (async () => {
      if (!waPhone) {
        const session = await fetchWebshopBrowserSession(params.tenant)
        waPhone = session.whatsapp_phone
      } else {
        await patchWebshopBrowserSession(params.tenant, { whatsapp_phone: waPhone })
      }

      if (waPhone) {
        setWhatsappPhone(waPhone)
        setCustomerInfo((prev) => ({
          ...prev,
          phone: waPhone!.startsWith('32') ? `+${waPhone}` : waPhone!,
        }))
      }

      fetch(`/api/whatsapp/settings?tenant=${params.tenant}`)
        .then((res) => res.json())
        .then((data) => {
          if (data.data?.whatsapp_number) {
            setBusinessWhatsApp(data.data.whatsapp_number.replace(/[^0-9]/g, ''))
          }
        })
        .catch((err) => console.error('Failed to fetch WhatsApp settings:', err))
    })()
  }, [params.tenant])

  useEffect(() => {
    setAutoPromoDiscount(0)
    setPromoCodeDiscount(0)
    void (async () => {
      await migrateLegacyWebshopLocalStorage(params.tenant)
      await loadData()
      await loadCart()
      setLoading(false)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.tenant])

  function firstAvailableScheduledDate(status: ShopStatus | null, closings: ExceptionalClosing[]): string {
    const todayB = getBelgiumDateString()
    const startOffset = status?.canOrder ? 0 : 1
    for (let i = startOffset; i < 120; i++) {
      const candidate = addDaysToBelgiumYMD(todayB, i)
      if (!isDateInExceptionalClosing(candidate, closings)) return candidate
    }
    return addDaysToBelgiumYMD(todayB, startOffset)
  }

  async function loadData() {
    const [tenant, delivery, status, closings] = await Promise.all([
      getTenantSettings(params.tenant),
      getDeliverySettings(params.tenant),
      getShopStatus(params.tenant),
      getExceptionalClosings(params.tenant),
    ])
    
    // Check of tenant bestaat - redirect naar niet gevonden als tenant null is
    if (!tenant) {
      window.location.href = kioskShopHref(params.tenant, 'home', {
        kiosk: isKiosk,
        shortUrls: shortKioskUrls,
      })
      return
    }
    
    setTenantSettings(tenant)
    setDeliverySettings(delivery)
    setShopStatus(status)
    setExceptionalClosings(closings || [])

    // Eerste beschikbare dag (Brussels) die niet in een uitzonderlijke sluiting valt
    setScheduledDate(firstAvailableScheduledDate(status, closings || []))
    
    let stripeReady = false
    try {
      const stripeRes = await fetch(
        `/api/stripe/online-checkout-ready?tenant=${encodeURIComponent(params.tenant)}`,
      )
      const stripeJson = (await stripeRes.json()) as { ready?: boolean }
      stripeReady = stripeJson.ready === true
    } catch {
      stripeReady = false
    }
    setStripeOnlineReady(stripeReady)

    const offered = webshopPaymentMethodsOffered(tenant?.payment_methods, stripeReady)
    setEnabledPaymentMethods(offered)
    setPaymentMethod(offered.includes('cash') || !stripeReady ? 'cash' : offered[0])
    
    // Default to pickup if delivery is not enabled
    if (!delivery?.delivery_enabled) {
      setOrderType('pickup')
    }
    
    // Ingelogde klant via browser-sessie (httpOnly cookie + Supabase)
    const session = await fetchWebshopBrowserSession(params.tenant)
    const customerId = session.shop_customer_id
    if (customerId) {
      const customer = await getCustomer(customerId, params.tenant)
      if (customer) {
        setLoggedInCustomerId(customerId)
        // Pre-fill customer info
        setCustomerInfo({
          name: customer.name,
          email: customer.email,
          phone: customer.phone || '',
          address: customer.address || '',
          postal_code: customer.postal_code || '',
          city: customer.city || '',
          notes: '',
        })
      }
    }
    
    // loading wordt na loadCart() gezet in useEffect
  }

  async function loadCart() {
    const session = await fetchWebshopBrowserSession(params.tenant)
    if (session.cart.length > 0) {
      setCart(session.cart as CartItem[])
    }
  }

  // Helper function to capitalize first letter of each word
  const capitalizeWords = (str: string) => {
    return str.replace(/\b\w/g, (char) => char.toUpperCase())
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target
    
    // Apply capitalization to text fields (not email)
    let processedValue = value
    if (name !== 'email' && name !== 'phone' && name !== 'postal_code') {
      processedValue = capitalizeWords(value)
    } else if (name === 'email') {
      processedValue = value.toLowerCase()
    }
    
    setCustomerInfo(prev => ({
      ...prev,
      [name]: processedValue
    }))
    if (
      orderType === 'delivery' &&
      (name === 'address' || name === 'postal_code' || name === 'city')
    ) {
      setDeliveryRadiusStatus('idle')
      setDeliveryRadiusDistanceKm(null)
    }
  }

  useEffect(() => {
    if (orderType !== 'delivery') {
      setDeliveryRadiusStatus('idle')
      setDeliveryRadiusDistanceKm(null)
      return
    }
    const { address, postal_code, city } = customerInfo
    if (!address.trim() || !postal_code.trim() || !city.trim()) {
      setDeliveryRadiusStatus('idle')
      setDeliveryRadiusDistanceKm(null)
      return
    }
    const ac = new AbortController()
    setDeliveryRadiusStatus('checking')
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch(
            `/api/shop/${encodeURIComponent(params.tenant)}/delivery-radius-check`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              cache: 'no-store',
              body: JSON.stringify({
                order_type: 'delivery',
                address: address.trim(),
                postal_code: postal_code.trim(),
                city: city.trim(),
              }),
              signal: ac.signal,
            },
          )
          const json = (await res.json()) as {
            allowed?: boolean
            distanceKm?: number | null
          }
          if (ac.signal.aborted) return
          setDeliveryRadiusDistanceKm(
            typeof json.distanceKm === 'number' ? json.distanceKm : null,
          )
          setDeliveryRadiusStatus(json.allowed === true ? 'ok' : 'out')
        } catch (e) {
          if (e instanceof DOMException && e.name === 'AbortError') return
          if (!ac.signal.aborted) setDeliveryRadiusStatus('error')
        }
      })()
    }, 700)
    return () => {
      ac.abort()
      clearTimeout(timer)
    }
  }, [
    orderType,
    customerInfo.address,
    customerInfo.postal_code,
    customerInfo.city,
    params.tenant,
  ])

  const subtotal = cart.reduce((sum, item) => sum + item.totalPrice * item.quantity, 0)
  const deliveryFee = orderType === 'delivery'? (deliverySettings?.delivery_fee || 0) : 0
  useEffect(() => {
    if (cart.length === 0 || tenantSettings?.promotions_enabled === false) {
      setAutoPromoDiscount(0)
      return
    }
    const ac = new AbortController()
    void (async () => {
      try {
        const res = await fetch(
          `/api/shop/${encodeURIComponent(params.tenant)}/promotion-discount`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            cache: 'no-store',
            body: JSON.stringify({
              cart: cart.map((c) => ({
                id: c.id,
                price: c.price,
                totalPrice: c.totalPrice,
                quantity: c.quantity,
              })),
            }),
            signal: ac.signal,
          },
        )
        const json = (await res.json()) as { discount?: number }
        if (!ac.signal.aborted) {
          setAutoPromoDiscount(Number(json.discount) || 0)
        }
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return
        if (!ac.signal.aborted) setAutoPromoDiscount(0)
      }
    })()
    return () => ac.abort()
  }, [cart, params.tenant, tenantSettings?.promotions_enabled])

  const discount = promoCodeDiscount > 0 ? promoCodeDiscount : autoPromoDiscount
  const total = subtotal + deliveryFee - discount

  const canSubmit = () => {
    if (!customerInfo.name || !customerInfo.phone || !customerInfo.email.trim() || !customerInfo.email.includes('@')) return false
    if (orderType === 'delivery' && (!customerInfo.address || !customerInfo.postal_code || !customerInfo.city)) return false
    if (cart.length === 0) return false
    if (!scheduledDate) return false
    if (isDateInExceptionalClosing(scheduledDate, exceptionalClosings)) return false
    // Blokkeer als minimale bestelling niet bereikt bij bezorging
    if (orderType === 'delivery' && deliverySettings?.min_order_amount && subtotal < deliverySettings.min_order_amount) return false
    if (orderType === 'delivery') {
      const addrComplete =
        !!customerInfo.address.trim() &&
        !!customerInfo.postal_code.trim() &&
        !!customerInfo.city.trim()
      if (addrComplete && deliveryRadiusStatus !== 'ok') return false
    }
    return true
  }

  const getSubmitError = () => {
    if (cart.length === 0) return t('checkoutPage.cartEmpty')
    if (!scheduledDate) return t('checkoutPage.selectDateRequired')
    if (isDateInExceptionalClosing(scheduledDate, exceptionalClosings))
      return t('checkoutPage.dateInClosingPeriod')
    if (!customerInfo.name) return t('checkoutPage.fillName')
    if (!customerInfo.phone) return t('checkoutPage.fillPhone')
    if (!customerInfo.email.trim() || !customerInfo.email.includes('@')) return t('checkoutPage.fillEmail')
    if (orderType === 'delivery') {
      if (!customerInfo.address) return t('checkoutPage.fillAddress')
      if (!customerInfo.postal_code) return t('checkoutPage.fillPostalCode')
      if (!customerInfo.city) return t('checkoutPage.fillCity')
      if (deliverySettings?.min_order_amount && subtotal < deliverySettings.min_order_amount)
        return t('checkoutPage.minDeliveryNotMet') || `Minimale bestelling voor bezorging is €${deliverySettings.min_order_amount.toFixed(2)}`
      if (deliveryRadiusStatus === 'checking') return t('checkoutPage.deliveryRadiusChecking')
      if (deliveryRadiusStatus === 'out') {
        const km = deliverySettings?.delivery_radius_km ?? 0
        return t('checkoutPage.deliveryOutOfRadius').replace('{km}', String(km))
      }
      if (deliveryRadiusStatus === 'error') return t('checkoutPage.deliveryRadiusUnavailable')
    }
    return null
  }

  const applyPromoCode = async () => {
    if (!promoCode.trim()) return
    setPromoError('')
    
    // Check promo code in database
    const { data, error } = await supabase
      .from('promotions')
      .select('*')
      .eq('tenant_slug', params.tenant)
      .eq('code', promoCode.toUpperCase())
      .eq('is_active', true)
      .single()
    
    if (error || !data) {
      setPromoError(t('checkoutPage.invalidCode'))
      setPromoCodeDiscount(0)
      return
    }
    
    // Check min order
    if (data.min_order_amount && subtotal < data.min_order_amount) {
      setPromoError(t('checkoutPage.minOrderNotReached').replace('{amount}', data.min_order_amount.toFixed(2)))
      setPromoCodeDiscount(0)
      return
    }
    
    // Check expiry
    if (data.expires_at && new Date(data.expires_at) < new Date()) {
      setPromoError(t('checkoutPage.codeExpired'))
      setPromoCodeDiscount(0)
      return
    }
    
    // Calculate discount
    let discountAmount = 0
    if (data.type === 'percentage') {
      discountAmount = subtotal * (data.value / 100)
      if (data.max_discount) {
        discountAmount = Math.min(discountAmount, data.max_discount)
      }
    } else if (data.type === 'fixed') {
      discountAmount = data.value
    }
    
    setPromoCodeDiscount(discountAmount)
    setPromoError('')
  }

  const handleSubmit = async () => {
    if (!canSubmit()) return
    if (scheduledDate && isDateInExceptionalClosing(scheduledDate, exceptionalClosings)) {
      alert(t('checkoutPage.dateInClosingPeriod'))
      return
    }
    setSubmitting(true)
    
    try {
      if (paymentMethod !== 'cash') {
        const stripeRes = await fetch(
          `/api/stripe/online-checkout-ready?tenant=${encodeURIComponent(params.tenant)}`,
        )
        const stripeJson = (await stripeRes.json().catch(() => null)) as { ready?: boolean } | null
        if (stripeJson?.ready !== true) {
          alert(t('checkoutPage.onlinePayUnavailable'))
          setSubmitting(false)
          return
        }
      }
      // Ordernummer wordt server-side atomair toegekend door
      // `orders_assign_webshop_order_number`(BEFORE INSERT trigger). De trigger
      // overschrijft `order_number = 0`met een per-tenant volgnummer
      // (`tenant_order_sequences`). Race-safe; geen client-side MAX+1 meer.
      const orderRes = await fetch(
        `/api/shop/${encodeURIComponent(params.tenant)}/webshop-order`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
          body: JSON.stringify({
            customer_name: customerInfo.name,
            customer_email: customerInfo.email.trim(),
            customer_phone: customerInfo.phone,
            customer_address:
              orderType === 'delivery'
                ? `${customerInfo.address}, ${customerInfo.postal_code} ${customerInfo.city}`
                : null,
            customer_notes: customerInfo.notes || null,
            order_type: orderType,
            scheduled_date: scheduledDate || null,
            scheduled_time: scheduledTime || null,
            status: paymentMethod === 'cash' ? 'new' : 'awaiting_payment',
            items: cart.map((item) => ({
              product_id: item.id,
              name: item.name,
              quantity: item.quantity,
              price: item.price,
              options: item.options,
              notes: item.notes,
              total_price: item.totalPrice * item.quantity,
            })),
            subtotal,
            delivery_fee: orderType === 'delivery' ? deliverySettings?.delivery_fee || 0 : 0,
            discount_amount: discount > 0 ? discount : 0,
            discount_code: promoCodeDiscount > 0 && promoCode ? promoCode.toUpperCase() : null,
            tax: 0,
            total,
            payment_method: paymentMethod === 'cash' ? 'cash' : 'online',
            payment_status: 'pending',
            delivery_address:
              orderType === 'delivery'
                ? {
                    address: customerInfo.address.trim(),
                    postal_code: customerInfo.postal_code.trim(),
                    city: customerInfo.city.trim(),
                  }
                : undefined,
          }),
        },
      )
      const orderPayload = (await orderRes.json().catch(() => null)) as {
        order?: { id: string; order_number: number }
        error?: string
        maxRadiusKm?: number
      } | null
      if (!orderRes.ok) {
        if (orderPayload?.error === 'delivery_radius') {
          const km = orderPayload.maxRadiusKm ?? deliverySettings?.delivery_radius_km ?? 0
          alert(t('checkoutPage.deliveryOutOfRadius').replace('{km}', String(km)))
          setDeliveryRadiusStatus('out')
          setSubmitting(false)
          return
        }
        throw new Error(orderPayload?.error || 'order_failed')
      }
      const order = orderPayload?.order
      if (!order?.id) throw new Error('order_failed')
      
      // Update promo usage if used
      if (discount > 0 && promoCode) {
        await supabase
          .from('promotions')
          .update({ usage_count: supabase.rpc('increment_usage') })
          .eq('tenant_slug', params.tenant)
          .eq('code', promoCode.toUpperCase())
      }
      
      // NOTE: Spaarpunten worden pas toegekend na goedkeuring door de zaak!
      // Dit gebeurt in de admin bestellingen pagina bij handleConfirmOrder
      if (loggedInCustomerId) {
        // Toon hoeveel punten ze KUNNEN verdienen (nog niet toegekend)
        const points = Math.floor(total)
        setEarnedPoints(points)
      }
      
      // Voor online betalingen (bancontact/kaart): doorsturen naar Stripe
      const isOnlinePayment = paymentMethod !== 'cash'
      if (isOnlinePayment) {
        try {
          const stripeRes = await fetch('/api/stripe/create-checkout', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json'},
            body: JSON.stringify({
              orderId: order.id,
              tenantSlug: params.tenant,
              successUrl: `${window.location.origin}${kioskShopHref(params.tenant, 'home', { kiosk: isKiosk, shortUrls: shortKioskUrls })}?payment=success&order=${order.order_number}`,
              cancelUrl: `${window.location.origin}${kioskShopHref(params.tenant, 'checkout', { kiosk: isKiosk, shortUrls: shortKioskUrls })}?payment=cancelled`,
            }),
          })
          const stripeData = await stripeRes.json()
          if (stripeData.url) {
            void patchWebshopBrowserSession(params.tenant, { cart: [] })
            window.location.href = stripeData.url
            return
          }
          await supabase
            .from('orders')
            .update({ payment_status: 'failed', status: 'cancelled' })
            .eq('id', order.id)
            .eq('tenant_slug', params.tenant)
          alert(
            stripeData.error
              ? `${t('checkoutPage.onlinePayFailed')}\n\n${String(stripeData.error)}`
              : t('checkoutPage.onlinePayFailed'),
          )
          setSubmitting(false)
          return
        } catch {
          await supabase
            .from('orders')
            .update({ payment_status: 'failed', status: 'cancelled' })
            .eq('id', order.id)
            .eq('tenant_slug', params.tenant)
          alert(t('checkoutPage.onlinePayFailed'))
          setSubmitting(false)
          return
        }
      }

      // IMPORTANT: Set success state FIRST before anything else
      setOrderNumber(order.order_number)
      setOrderSuccess(true)
      
      void patchWebshopBrowserSession(params.tenant, { cart: [] })
      
      // Geen WhatsApp bij plaatsen: klantmail gaat pas ná goedkeuring door de zaak.
      if (whatsappPhone && businessWhatsApp) {
        setTimeout(() => {
          window.location.href = `https://wa.me/${businessWhatsApp}`
        }, 2000)
      }
      
      // Scroll to top for mobile
      setTimeout(() => {
        window.scrollTo(0, 0)
      }, 50)
      
    } catch (error) {
      console.error('Error submitting order:', error)
      alert(t('checkoutPage.somethingWentWrong'))
    }
    
    setSubmitting(false)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center notranslate" translate="no">
        <div
          className="w-12 h-12 border-4 rounded-full animate-spin"
          style={{ borderColor: `${primaryColor}40`, borderTopColor: primaryColor }}
          aria-hidden
        />
      </div>
    )
  }

  // Success screen - Wacht op bevestiging (MOET VOOR empty cart check!)
  if (orderSuccess) {
    return (
      <div style={{ minHeight: '100dvh'}} className="bg-gray-50 flex items-center justify-center p-4 notranslate" translate="no">
        <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full text-center shadow-xl">
          <div className="w-24 h-24 rounded-full mx-auto mb-6 flex items-center justify-center text-5xl bg-blue-100">
            
          </div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">{t('checkoutPage.orderReceived')}</h1>
          <p className="text-gray-600 mb-6">
            {t('checkoutPage.orderReceivedDesc').replace('{orderNumber}', String(orderNumber))}
          </p>
          
          <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 mb-6">
            <p className="text-blue-800 font-medium mb-2"> {t('checkoutPage.waitForConfirmation')}</p>
            <p className="text-blue-600 text-sm">{t('checkoutPage.waitForConfirmationDesc')}</p>
          </div>
          
          <div className="bg-gray-50 rounded-2xl p-4 mb-6">
            <p className="text-gray-500 text-sm mb-1">{t('checkoutPage.orderNumber')}</p>
            <p className="text-3xl font-bold" style={{ color: primaryColor }}>#{orderNumber}</p>
          </div>
          
          {earnedPoints > 0 && loggedInCustomerId && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-2xl p-4 mb-6">
              <p className="text-yellow-800 font-medium"> {t('checkoutPage.canEarnPoints').replace('{points}', String(earnedPoints))}</p>
              <p className="text-yellow-600 text-sm">{t('checkoutPage.pointsAfterApproval')}</p>
            </div>
          )}
          
          <div className="space-y-3">
            <Link
              href={shop('menu')}
              style={{ backgroundColor: primaryColor }}
              className="block w-full text-white font-bold py-4 rounded-2xl hover:opacity-90 transition-colors"
            >
              {t('checkoutPage.backToMenu')}
            </Link>
            {!isKiosk && (
              <Link
                href={shop('home')}
                className="block w-full bg-gray-100 text-gray-700 font-medium py-4 rounded-2xl hover:bg-gray-200 transition-colors"
              >
                {t('checkoutPage.toHomepage')}
              </Link>
            )}
          </div>
        </div>
      </div>
    )
  }

  // Empty cart
  if (cart.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4 notranslate" translate="no">
        <div className="text-center">
          <span className="text-6xl mb-4 block"></span>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">{t('checkoutPage.emptyCart')}</h1>
          <p className="text-gray-500 mb-6">{t('checkoutPage.emptyCartDesc')}</p>
          <Link
            href={shop('menu')}
            style={{ backgroundColor: primaryColor }}
            className="inline-block text-white font-bold py-4 px-8 rounded-2xl hover:opacity-90 transition-colors"
          >
            {t('checkoutPage.viewMenu')}
          </Link>
        </div>
      </div>
    )
  }

  const todayBrussels = getBelgiumDateString()
  const minDatePicker = shopStatus?.canOrder ? todayBrussels : addDaysToBelgiumYMD(todayBrussels, 1)
  const maxDatePicker = addDaysToBelgiumYMD(todayBrussels, 30)

  return (
    <div
      style={{ width: '100%', maxWidth: '100%', overflowX: 'clip'}}
      className={`min-h-screen bg-gray-50 notranslate${isKiosk ? ' kiosk-touch-ui': ''}`}
      translate="no"
    >
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white shadow-sm">
        <div className="px-4 py-3 flex items-center justify-between max-w-2xl mx-auto">
          <Link
            href={shop('menu')}
            className="flex items-center gap-1.5 text-gray-500 hover:text-gray-700 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            <span className="text-sm font-medium hidden sm:inline">{t('checkoutPage.back')}</span>
          </Link>
          <div className="text-center">
            <h1 className="font-bold text-base text-gray-900">{t('checkoutPage.checkout')}</h1>
            {tenantSettings?.business_name && (
              <p className="text-xs text-gray-400">{tenantSettings.business_name}</p>
            )}
          </div>
          <div className="w-16"></div>
        </div>
      </header>

      <main className="px-3 sm:px-4 py-4 sm:py-6 max-w-2xl mx-auto pb-6">
        <div className="space-y-4 sm:space-y-6">
          {/* Left Column - Forms */}
          <div className="space-y-4 sm:space-y-6">
            {/* Order Type */}
            <div className="bg-white rounded-xl sm:rounded-2xl p-4 sm:p-6 shadow-sm">
              <h2 className="text-lg font-bold text-gray-900 mb-4">{t('checkoutPage.howReceiveOrder')}</h2>
              <div className="grid grid-cols-2 gap-2 sm:gap-4">
                <button
                  type="button"
                  onClick={() => setOrderType('pickup')}
                  style={orderType === 'pickup'? { borderColor: primaryColor, backgroundColor: `${primaryColor}10`} : {}}
                  className={`rounded-xl border-2 transition-all touch-manipulation ${
                    isKiosk ? 'min-h-[56px] p-5': 'p-4'
                  } ${orderType === 'pickup'? '' : 'border-gray-200 hover:border-gray-300'}`}
                >
                  <span className="text-3xl block mb-2"></span>
                  <span className="font-bold text-gray-900">{t('checkoutPage.pickup')}</span>
                  <span className="block text-sm text-gray-500">
                    {deliverySettings?.pickup_time_minutes ? `~${deliverySettings.pickup_time_minutes} min`: t('checkoutPage.readyDirect')}
                  </span>
                </button>
                
                {deliverySettings?.delivery_enabled && (
                  <button
                    type="button"
                    onClick={() => setOrderType('delivery')}
                    style={orderType === 'delivery'? { borderColor: primaryColor, backgroundColor: `${primaryColor}10`} : {}}
                    className={`rounded-xl border-2 transition-all touch-manipulation ${
                      isKiosk ? 'min-h-[56px] p-5': 'p-4'
                    } ${orderType === 'delivery'? '' : 'border-gray-200 hover:border-gray-300'}`}
                  >
                    <span className="text-3xl block mb-2"></span>
                    <span className="font-bold text-gray-900">{t('checkoutPage.delivery')}</span>
                    <span className="block text-sm text-gray-500">
                      +€{deliverySettings?.delivery_fee?.toFixed(2) || '0.00'}
                    </span>
                  </button>
                )}
              </div>
              
              {orderType === 'delivery' && deliverySettings?.min_order_amount && subtotal < deliverySettings.min_order_amount && (
                <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl text-red-800 text-sm font-medium">
                   {t('checkoutPage.minDelivery')} €{deliverySettings.min_order_amount.toFixed(2)} — {t('checkoutPage.minDeliveryNotMet') || 'Jouw bestelling is te laag voor bezorging.'}
                </div>
              )}

            </div>

            {/* Date & Time Picker */}
            <div className="bg-white rounded-xl sm:rounded-2xl p-4 sm:p-6 shadow-sm">
              <h2 className="text-lg font-bold text-gray-900 mb-4"> {t('checkoutPage.whenPickup')}</h2>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                {/* Date picker — kalender */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkoutPage.date')}</label>
                  <input
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => { setScheduledDate(e.target.value); setScheduledDateDisplay(e.target.value) }}
                    min={minDatePicker}
                    max={maxDatePicker}
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:border-transparent transition-all"
                  />
                </div>

                {/* Time input — HH:MM tekstveld */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkoutPage.time')}</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="00:00"
                    maxLength={5}
                    value={scheduledTime}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 4)
                      const formatted = digits.length > 2 ? digits.slice(0,2) + ':'+ digits.slice(2) : digits
                      setScheduledTime(formatted)
                    }}
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:border-transparent transition-all text-center text-lg tracking-widest"
                  />
                </div>
              </div>

              {scheduledDate && isDateInExceptionalClosing(scheduledDate, exceptionalClosings) && (
                <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl text-red-800 text-sm font-medium">
                   {t('checkoutPage.dateInClosingPeriod')}
                </div>
              )}
            </div>

            {/* Customer Info */}
            <div className="bg-white rounded-xl sm:rounded-2xl p-4 sm:p-6 shadow-sm">
              <div className="mb-4">
              <h2 className="text-lg font-bold text-gray-900 mb-2">{t('checkoutPage.yourDetails')}</h2>
              
              {!loggedInCustomerId && (
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-4">
                  <p className="text-blue-800 font-medium mb-3"> {t('checkoutPage.loginForPoints')}</p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <Link
                      href={shop('accountLogin')}
                      style={{ backgroundColor: primaryColor }}
                      className="flex-1 text-center text-white font-medium py-2 px-4 rounded-lg hover:opacity-90 transition-opacity"
                    >
                      {t('checkoutPage.login')}
                    </Link>
                    <Link
                      href={shop('accountRegister')}
                      className="flex-1 text-center bg-white border border-gray-200 text-gray-700 font-medium py-2 px-4 rounded-lg hover:bg-gray-50 transition-colors"
                    >
                      {t('checkoutPage.createAccount')}
                    </Link>
                  </div>
                  <p className="text-blue-600 text-sm mt-3 text-center">{t('checkoutPage.orOrderAsGuest')}</p>
                </div>
              )}
              
              {loggedInCustomerId && (
                <div className="bg-green-50 border border-green-200 rounded-xl p-3 mb-4">
                  <p className="text-green-700 font-medium"> {t('checkoutPage.loggedInPoints')}</p>
                </div>
              )}
            </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkoutPage.name')} <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    name="name"
                    value={customerInfo.name}
                    onChange={handleInputChange}
                    placeholder={t('checkoutPage.name')}
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:border-transparent transition-all"
                    style={{ '--tw-ring-color': primaryColor } as React.CSSProperties}
                  />
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkoutPage.phone')} <span className="text-red-500">*</span></label>
                    <input
                      type="tel"
                      name="phone"
                      value={customerInfo.phone}
                      onChange={handleInputChange}
                      placeholder="+32 ..."
                      className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:border-transparent transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkoutPage.email')} <span className="text-red-500">*</span></label>
                    <input
                      type="email"
                      name="email"
                      required
                      value={customerInfo.email}
                      onChange={handleInputChange}
                      placeholder="naam@email.com"
                      className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:border-transparent transition-all"
                    />
                  </div>
                </div>

                {orderType === 'delivery' && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkoutPage.address')} <span className="text-red-500">*</span></label>
                      <input
                        type="text"
                        name="address"
                        value={customerInfo.address}
                        onChange={handleInputChange}
                        placeholder={t('checkoutPage.streetNumber')}
                        className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:border-transparent transition-all"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkoutPage.postalCode')} <span className="text-red-500">*</span></label>
                        <input
                          type="text"
                          name="postal_code"
                          value={customerInfo.postal_code}
                          onChange={handleInputChange}
                          placeholder="1234"
                          className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:border-transparent transition-all"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkoutPage.city')} <span className="text-red-500">*</span></label>
                        <input
                          type="text"
                          name="city"
                          value={customerInfo.city}
                          onChange={handleInputChange}
                          placeholder={t('checkoutPage.city')}
                          className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:border-transparent transition-all"
                        />
                      </div>
                    </div>
                    {deliverySettings?.delivery_radius_km != null &&
                      deliverySettings.delivery_radius_km > 0 && (
                        <p className="text-sm text-gray-500">
                          {t('checkoutPage.deliveryRadiusHint').replace(
                            '{km}',
                            String(deliverySettings.delivery_radius_km),
                          )}
                        </p>
                      )}
                    {deliveryRadiusStatus === 'checking' && (
                      <p className="text-sm text-gray-500">{t('checkoutPage.deliveryRadiusChecking')}</p>
                    )}
                    {deliveryRadiusStatus === 'out' && (
                      <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-800 text-sm font-medium">
                        {t('checkoutPage.deliveryOutOfRadius').replace(
                          '{km}',
                          String(deliverySettings?.delivery_radius_km ?? 0),
                        )}
                        {deliveryRadiusDistanceKm != null && (
                          <span className="block font-normal mt-1">
                            {t('checkoutPage.deliveryRadiusDistance').replace(
                              '{distance}',
                              deliveryRadiusDistanceKm.toFixed(1),
                            )}
                          </span>
                        )}
                      </div>
                    )}
                    {deliveryRadiusStatus === 'error' && (
                      <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-sm">
                        {t('checkoutPage.deliveryRadiusUnavailable')}
                      </div>
                    )}
                  </>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('checkoutPage.notes')}</label>
                  <textarea
                    name="notes"
                    value={customerInfo.notes}
                    onChange={handleInputChange}
                    placeholder={t('checkoutPage.notesPlaceholder')}
                    rows={2}
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:border-transparent transition-all resize-none"
                  />
                </div>
              </div>
            </div>

            {/* Payment Method */}
            <div className="bg-white rounded-xl sm:rounded-2xl p-4 sm:p-6 shadow-sm">
              <h2 className="text-lg font-bold text-gray-900 mb-4">{t('checkoutPage.paymentMethod')}</h2>
              <div className="grid grid-cols-2 gap-2 sm:gap-4">
                {/* Cash optie - alleen tonen als ingeschakeld */}
                {enabledPaymentMethods.includes('cash') && (
                  <button
                    onClick={() => setPaymentMethod('cash')}
                    style={paymentMethod === 'cash'? { borderColor: primaryColor, backgroundColor: `${primaryColor}10`} : {}}
                    className={`p-4 rounded-xl border-2 transition-all ${
                      paymentMethod === 'cash'? '' : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <span className="text-3xl block mb-2"></span>
                    <span className="font-bold text-gray-900">{t('checkoutPage.cash')}</span>
                    <span className="block text-sm text-gray-500">{orderType === 'pickup'? t('checkoutPage.payAtPickup') : t('checkoutPage.payAtDelivery')}</span>
                  </button>
                )}
                
                {/* Online betaling opties */}
                {enabledPaymentMethods.includes('bancontact') && (
                  <button
                    onClick={() => setPaymentMethod('bancontact')}
                    style={paymentMethod === 'bancontact'? { borderColor: primaryColor, backgroundColor: `${primaryColor}10`} : {}}
                    className={`p-4 rounded-xl border-2 transition-all ${
                      paymentMethod === 'bancontact'? '' : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <span className="text-3xl block mb-2"></span>
                    <span className="font-bold text-gray-900">Bancontact</span>
                    <span className="block text-sm text-gray-500">{t('checkoutPage.securePayment')}</span>
                  </button>
                )}
                
                {enabledPaymentMethods.includes('visa') && (
                  <button
                    onClick={() => setPaymentMethod('visa')}
                    style={paymentMethod === 'visa'? { borderColor: primaryColor, backgroundColor: `${primaryColor}10`} : {}}
                    className={`p-4 rounded-xl border-2 transition-all ${
                      paymentMethod === 'visa'? '' : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <span className="text-3xl block mb-2"></span>
                    <span className="font-bold text-gray-900">Visa</span>
                    <span className="block text-sm text-gray-500">{t('checkoutPage.securePayment')}</span>
                  </button>
                )}
                
                {enabledPaymentMethods.includes('mastercard') && (
                  <button
                    onClick={() => setPaymentMethod('mastercard')}
                    style={paymentMethod === 'mastercard'? { borderColor: primaryColor, backgroundColor: `${primaryColor}10`} : {}}
                    className={`p-4 rounded-xl border-2 transition-all ${
                      paymentMethod === 'mastercard'? '' : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <span className="text-3xl block mb-2"></span>
                    <span className="font-bold text-gray-900">Mastercard</span>
                    <span className="block text-sm text-gray-500">{t('checkoutPage.securePayment')}</span>
                  </button>
                )}
                
                {enabledPaymentMethods.includes('paypal') && (
                  <button
                    onClick={() => setPaymentMethod('paypal')}
                    style={paymentMethod === 'paypal'? { borderColor: primaryColor, backgroundColor: `${primaryColor}10`} : {}}
                    className={`p-4 rounded-xl border-2 transition-all ${
                      paymentMethod === 'paypal'? '' : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <span className="text-3xl block mb-2">🅿</span>
                    <span className="font-bold text-gray-900">PayPal</span>
                    <span className="block text-sm text-gray-500">{t('checkoutPage.securePayment')}</span>
                  </button>
                )}
                
                {enabledPaymentMethods.includes('ideal') && (
                  <button
                    onClick={() => setPaymentMethod('ideal')}
                    style={paymentMethod === 'ideal'? { borderColor: primaryColor, backgroundColor: `${primaryColor}10`} : {}}
                    className={`p-4 rounded-xl border-2 transition-all ${
                      paymentMethod === 'ideal'? '' : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <span className="text-3xl block mb-2"></span>
                    <span className="font-bold text-gray-900">iDEAL</span>
                    <span className="block text-sm text-gray-500">{t('checkoutPage.securePayment')}</span>
                  </button>
                )}
              </div>
              
              {!stripeOnlineReady &&
              (tenantSettings?.payment_methods || []).some(isWebshopOnlinePaymentMethodId) ? (
                <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-sm">
                  {t('checkoutPage.onlinePayNotActiveHint')}
                </div>
              ) : stripeOnlineReady && paymentMethod !== 'cash' ? (
                <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-xl text-blue-800 text-sm">
                  {t('checkoutPage.onlineRedirectHint')}
                </div>
              ) : null}
            </div>
          </div>

          {/* Right Column - Order Summary */}
          <div>
            <div className="bg-white rounded-2xl p-6 shadow-sm sticky top-24">
              <h2 className="text-lg font-bold text-gray-900 mb-4">{t('checkoutPage.yourOrder')}</h2>
              
              <div className="space-y-3 sm:space-y-4 max-h-80 overflow-y-auto mb-6">
                {cart.map((item, index) => (
                  <div key={index} className="flex gap-3 sm:gap-4">
                    {item.image_url ? (
                      <img src={item.image_url} alt={item.name} className="w-12 h-12 sm:w-16 sm:h-16 object-cover rounded-lg" />
                    ) : (
                      <div className="w-12 h-12 sm:w-16 sm:h-16 bg-gray-100 rounded-lg flex items-center justify-center text-xl sm:text-2xl"></div>
                    )}
                    <div className="flex-1">
                      <div className="flex justify-between">
                        <span className="font-medium text-gray-900">{item.quantity}x {item.name}</span>
                        <span className="font-bold" style={{ color: primaryColor }}>€{(item.totalPrice * item.quantity).toFixed(2)}</span>
                      </div>
                      {item.options && item.options.length > 0 && (
                        <p className="text-sm text-gray-500">{item.options.map(o => o.name).join(', ')}</p>
                      )}
                      {item.notes && (
                        <p className="text-sm text-orange-500 font-medium"> {item.notes}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Promo Code */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">{t('checkoutPage.promoCode')}</label>
                <div className="flex gap-2 w-full">
                  <input
                    type="text"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                    placeholder="CODE"
                    className="flex-1 min-w-0 px-3 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:border-transparent transition-all uppercase text-sm"
                  />
                  <button
                    onClick={applyPromoCode}
                    className="px-4 py-3 bg-gray-100 hover:bg-gray-200 rounded-xl font-medium transition-colors text-sm whitespace-nowrap shrink-0"
                  >
                    {t('checkoutPage.apply')}
                  </button>
                </div>
                {promoError && <p className="text-red-500 text-sm mt-2">{promoError}</p>}
                {promoCodeDiscount > 0 && (
                  <p className="text-green-600 text-sm mt-2">{t('checkoutPage.discountApplied')}</p>
                )}
                {promoCodeDiscount === 0 && autoPromoDiscount > 0 && (
                  <p className="text-green-600 text-sm mt-2">{t('checkoutPage.promoAutoApplied')}</p>
                )}
              </div>

              {/* Totals */}
              <div className="border-t pt-4 space-y-2">
                <div className="flex justify-between text-gray-600">
                  <span>{t('checkoutPage.subtotal')}</span>
                  <span>€{subtotal.toFixed(2)}</span>
                </div>
                {deliveryFee > 0 && (
                  <div className="flex justify-between text-gray-600">
                    <span>{t('checkoutPage.deliveryFee')}</span>
                    <span>€{deliveryFee.toFixed(2)}</span>
                  </div>
                )}
                {discount > 0 && (
                  <div className="flex justify-between text-green-600">
                    <span>{t('checkoutPage.discount')}</span>
                    <span>-€{discount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-xl font-bold text-gray-900 pt-2 border-t">
                  <span>{t('checkoutPage.total')}</span>
                  <span style={{ color: primaryColor }}>€{total.toFixed(2)}</span>
                </div>
              </div>

              {/* Submit Error Message */}
              {getSubmitError() && (
                <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm text-center">
                   {getSubmitError()}
                </div>
              )}

              {/* Submit Button */}
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!canSubmit() || submitting}
                style={{ backgroundColor: canSubmit() ? primaryColor : undefined }}
                className={`w-full mt-4 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-bold rounded-2xl transition-colors flex items-center justify-center gap-2 touch-manipulation ${
                  isKiosk ? 'py-5 text-lg min-h-[58px]': 'py-4'
                }`}
              >
                {submitting ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" aria-hidden />
                    <span>{t('checkoutPage.placingOrder')}</span>
                  </>
                ) : (
                  <>
                    <span>{t('checkoutPage.placeOrder')}</span>
                    <span className="bg-white/20 px-3 py-1 rounded-full">€{total.toFixed(2)}</span>
                  </>
                )}
              </button>

              <p className="text-center text-sm text-gray-500 mt-4">
                {t('checkoutPage.agreeTerms')}
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
