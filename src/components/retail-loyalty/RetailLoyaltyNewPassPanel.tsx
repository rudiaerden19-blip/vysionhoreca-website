'use client'

import { useState } from 'react'
import { useLanguage } from '@/i18n'
import { authFetch } from '@/lib/auth-headers'
import {
  capitalizeCustomerWords,
  normalizeCustomerBtwNumber,
} from '@/lib/capitalize-customer-fields'
import { RetailLoyaltyPassShare } from '@/components/retail-loyalty/RetailLoyaltyPassShare'
import type { RetailLoyaltyMemberPublic } from '@/lib/retail-loyalty/types'
import { useRetailAdminOskFieldHandlers } from '@/lib/retail-admin-osk-field'

type SearchHit = {
  customer: {
    id: string
    name: string
    email: string
    phone: string | null
    address: string | null
    postal_code: string | null
    city: string | null
    btw_number: string | null
  }
  loyaltyMember: RetailLoyaltyMemberPublic | null
}

type SearchPhase = 'idle' |  'searching' |  'done'

function splitCustomerName(full: string): { first: string; last: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return { first: '', last: ''}
  if (parts.length === 1) return { first: parts[0], last: ''}
  return { first: parts[0], last: parts.slice(1).join(' ') }
}

export function RetailLoyaltyNewPassPanel({
  tenant,
  onCreated,
}: {
  tenant: string
  onCreated: () => void | Promise<void>
}) {
  const { t } = useLanguage()
  const oskField = useRetailAdminOskFieldHandlers()
  const [searchQuery, setSearchQuery] = useState('')
  const [searchPhase, setSearchPhase] = useState<SearchPhase>('idle')
  const [results, setResults] = useState<SearchHit[]>([])
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null)
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false)

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [street, setStreet] = useState('')
  const [postalCode, setPostalCode] = useState('')
  const [city, setCity] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [btwNumber, setBtwNumber] = useState('')

  const [creating, setCreating] = useState(false)
  const [lastCreatedCode, setLastCreatedCode] = useState<string | null>(null)
  const [lastCreatedDisplayName, setLastCreatedDisplayName] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const selectedHit = results.find((r) => r.customer.id === selectedCustomerId) ?? null

  function applyHitToForm(hit: SearchHit) {
    setSelectedCustomerId(hit.customer.id)
    setShowNewCustomerForm(false)
    const { first, last } = splitCustomerName(hit.customer.name)
    setFirstName(capitalizeCustomerWords(first))
    setLastName(capitalizeCustomerWords(last))
    setEmail(hit.customer.email)
    setPhone(hit.customer.phone ?? '')
    setStreet(capitalizeCustomerWords(hit.customer.address ?? ''))
    setPostalCode(hit.customer.postal_code ?? '')
    setCity(capitalizeCustomerWords(hit.customer.city ?? ''))
    setBtwNumber(hit.customer.btw_number ?? '')
    if (hit.loyaltyMember) {
      setLastCreatedCode(hit.loyaltyMember.card_code)
    } else {
      setLastCreatedCode(null)
    }
  }

  async function runSearch() {
    const q = searchQuery.trim()
    if (q.length < 2) return
    setSearchPhase('searching')
    setFeedback(null)
    setLastCreatedCode(null)
    setSelectedCustomerId(null)
    setShowNewCustomerForm(false)
    try {
      const res = await authFetch(
        `/api/retail/loyalty/customer-search?tenant=${encodeURIComponent(tenant)}&q=${encodeURIComponent(q)}`,
      )
      const json = (await res.json()) as { ok?: boolean; results?: SearchHit[] }
      const list = json.ok && Array.isArray(json.results) ? json.results : []
      setResults(list)
      if (list.length === 0) {
        setShowNewCustomerForm(true)
        if (q.includes('@')) setEmail(q)
        else if (/^[\d+\s()-]+$/.test(q)) setPhone(q)
        else {
          const { first, last } = splitCustomerName(q)
          setFirstName(capitalizeCustomerWords(first))
          setLastName(capitalizeCustomerWords(last))
        }
      } else if (list.length === 1) {
        applyHitToForm(list[0])
      }
    } finally {
      setSearchPhase('done')
    }
  }

  function resetNewPassForm(keepSuccess?: { cardCode: string; displayName?: string }) {
    setSearchQuery('')
    setSearchPhase('idle')
    setResults([])
    setSelectedCustomerId(null)
    setShowNewCustomerForm(false)
    setFirstName('')
    setLastName('')
    setStreet('')
    setPostalCode('')
    setCity('')
    setPhone('')
    setEmail('')
    setBtwNumber('')
    if (keepSuccess) {
      setLastCreatedCode(keepSuccess.cardCode)
    } else {
      setLastCreatedCode(null)
    }
  }

  function buildDisplayName(): string {
    return capitalizeCustomerWords(`${firstName.trim()} ${lastName.trim()}`.trim())
  }

  async function savePass(sendEmail: boolean, opts?: { resendExistingPass?: boolean }) {
    const displayName = buildDisplayName()
    if (!firstName.trim()) {
      alert(t('retailLoyalty.newPassFirstNameRequired'))
      return
    }
    if (!lastName.trim()) {
      alert(t('retailLoyalty.newPassLastNameRequired'))
      return
    }
    if (!email.trim()) {
      alert(t('retailLoyalty.newPassEmailRequired'))
      return
    }
    setCreating(true)
    setFeedback(null)
    try {
      const btw = btwNumber.trim() ? normalizeCustomerBtwNumber(btwNumber) : undefined
      const res = await authFetch('/api/retail/loyalty/members', {
        method: 'POST',
        body: JSON.stringify({
          tenantSlug: tenant,
          display_name: displayName,
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          phone: phone.trim() || undefined,
          email: email.trim(),
          address: street.trim() ? capitalizeCustomerWords(street.trim()) : undefined,
          postal_code: postalCode.trim() || undefined,
          city: city.trim() ? capitalizeCustomerWords(city.trim()) : undefined,
          btw_number: btw || undefined,
          shop_customer_id: selectedCustomerId ?? undefined,
          sendPassEmail: sendEmail,
          resendExistingPass: opts?.resendExistingPass === true,
        }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        member?: { card_code: string }
        emailSent?: boolean
        warning?: string
        error?: string
      }
      if (!json.ok || !json.member) {
        if (json.error === 'email_has_active_pass') {
          alert(t('retailLoyalty.emailAlreadyHasPass'))
        } else if (json.error === 'smtp_not_configured') {
          alert(t('retailLoyalty.emailNotConfigured'))
        } else {
          alert(t('retailLoyalty.createError'))
        }
        return
      }
      resetNewPassForm({ cardCode: json.member.card_code, displayName })
      setLastCreatedDisplayName(displayName)
      if (json.warning === 'smtp_not_configured' || json.error === 'smtp_not_configured') {
        setFeedback(t('retailLoyalty.emailNotConfigured'))
      } else if (json.warning === 'existing_pass_mailed' || json.error === 'existing_pass_mailed') {
        setFeedback(t('retailLoyalty.existingPassMailed'))
      } else if (json.warning === 'email_send_failed' || json.error === 'email_send_failed') {
        setFeedback(t('retailLoyalty.passEmailFailed'))
      } else if (sendEmail && json.emailSent) {
        setFeedback(t('retailLoyalty.passEmailSent'))
      } else if (sendEmail && !json.emailSent) {
        setFeedback(t('retailLoyalty.passEmailFailed'))
      }
      await onCreated()
    } finally {
      setCreating(false)
    }
  }

  const notFound =
    searchPhase === 'done' && searchQuery.trim().length >= 2 && results.length === 0

  return (
    <section className="mb-8 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <h2 className="mb-3 text-lg font-semibold">{t('retailLoyalty.newPassTitle')}</h2>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <input
          type="search"
          value={searchQuery}
          {...oskField}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void runSearch()
            }
          }}
          placeholder={t('retailLoyalty.customerSearchPlaceholder')}
          className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm"
        />
        <button
          type="button"
          disabled={searchPhase === 'searching' || searchQuery.trim().length < 2}
          onClick={() => void runSearch()}
          className="rounded-lg border border-gray-300 bg-gray-50 px-4 py-2 text-sm font-semibold text-gray-900 disabled:opacity-50"
        >
          {searchPhase === 'searching'
            ? t('retailLoyalty.customerSearching')
            : t('retailLoyalty.customerSearch')}
        </button>
      </div>

      {results.length > 1 ? (
        <ul className="mb-4 divide-y divide-gray-100 rounded-lg border border-gray-100">
          {results.map((hit) => (
            <li key={hit.customer.id}>
              <button
                type="button"
                onClick={() => applyHitToForm(hit)}
                className={`flex w-full flex-col items-start px-3 py-2.5 text-left text-sm hover:bg-gray-50 ${
                  selectedCustomerId === hit.customer.id ? 'bg-emerald-50': ''
                }`}
              >
                <span className="font-semibold text-gray-900">{hit.customer.name}</span>
                <span className="text-xs text-gray-600">{hit.customer.email}</span>
                {hit.loyaltyMember ? (
                  <span className="mt-0.5 text-xs font-medium text-emerald-700">
                    {t('retailLoyalty.customerHasPass')}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {notFound ? (
        <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">
          {t('retailLoyalty.customerNotFound')}
        </p>
      ) : null}

      {selectedHit && !showNewCustomerForm && !notFound ? (
        <p className="mb-3 text-sm text-gray-600">
          {selectedHit.loyaltyMember
            ? t('retailLoyalty.customerExistingPass')
            : t('retailLoyalty.customerFoundNoPass')}
        </p>
      ) : null}

      {(searchPhase === 'done' && searchQuery.trim().length >= 2) ||
      selectedCustomerId ||
      showNewCustomerForm ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="font-medium text-gray-700">{t('retailLoyalty.fieldFirstName')}</span>
              <input
                type="text"
                value={firstName}
                {...oskField}
                onChange={(e) => setFirstName(e.target.value)}
                onBlur={() => setFirstName((v) => capitalizeCustomerWords(v))}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-gray-700">{t('retailLoyalty.fieldLastName')}</span>
              <input
                type="text"
                value={lastName}
                {...oskField}
                onChange={(e) => setLastName(e.target.value)}
                onBlur={() => setLastName((v) => capitalizeCustomerWords(v))}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="font-medium text-gray-700">{t('retailLoyalty.fieldStreet')}</span>
              <input
                type="text"
                value={street}
                {...oskField}
                onChange={(e) => setStreet(e.target.value)}
                onBlur={() => setStreet((v) => capitalizeCustomerWords(v))}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-gray-700">{t('retailLoyalty.fieldPostalCode')}</span>
              <input
                type="text"
                value={postalCode}
                {...oskField}
                onChange={(e) => setPostalCode(e.target.value)}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-gray-700">{t('retailLoyalty.fieldCity')}</span>
              <input
                type="text"
                value={city}
                {...oskField}
                onChange={(e) => setCity(e.target.value)}
                onBlur={() => setCity((v) => capitalizeCustomerWords(v))}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="font-medium text-gray-700">{t('retailLoyalty.fieldBtwNumber')}</span>
              <input
                type="text"
                value={btwNumber}
                {...oskField}
                onChange={(e) => setBtwNumber(e.target.value)}
                onBlur={() => {
                  const n = btwNumber.trim()
                  if (n) setBtwNumber(normalizeCustomerBtwNumber(n))
                }}
                placeholder="BE0123456789"
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              />
              <span className="mt-1 block text-xs text-gray-500">{t('retailLoyalty.fieldBtwHint')}</span>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-gray-700">{t('retailLoyalty.fieldPhone')}</span>
              <input
                type="tel"
                value={phone}
                {...oskField}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-gray-700">{t('retailLoyalty.fieldEmail')}</span>
              <input
                type="email"
                value={email}
                {...oskField}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={creating}
              onClick={() => void savePass(true)}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {creating ? t('retailLoyalty.creating') : t('retailLoyalty.createPassAndEmail')}
            </button>
            <button
              type="button"
              disabled={creating}
              onClick={() => void savePass(false)}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800 disabled:opacity-50"
            >
              {t('retailLoyalty.createPassOnly')}
            </button>
            {selectedHit?.loyaltyMember ? (
              <button
                type="button"
                disabled={creating || !email.trim()}
                onClick={() => void savePass(true, { resendExistingPass: true })}
                className="rounded-lg border border-emerald-600 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-900 disabled:opacity-50"
              >
                {t('retailLoyalty.resendPassEmail')}
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <p className="text-xs text-gray-500">{t('retailLoyalty.customerSearchHint')}</p>
      )}

      {feedback ? <p className="mt-2 text-sm text-emerald-700">{feedback}</p> : null}

      {lastCreatedCode ? (
        <div className="mt-4">
          <RetailLoyaltyPassShare
            tenantSlug={tenant}
            cardCode={lastCreatedCode}
            displayName={lastCreatedDisplayName ?? undefined}
            pointsBalance={selectedHit?.loyaltyMember?.points_balance ?? 0}
          />
        </div>
      ) : null}
      <p className="mt-2 text-xs text-gray-500">{t('retailLoyalty.cardCodeHint')}</p>
    </section>
  )
}
