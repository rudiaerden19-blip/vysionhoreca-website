'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/**
 * Vroeger: gecombineerde «Rapportages» (X/Z/boekhouding). Dat dubbelde Z-rapport/kasboek.
 * Omzet-overzicht leeft op /rapporten/overzicht; Z op /z-rapport.
 */
export default function RapportenLegacyRedirect({ params }: { params: { tenant: string } }) {
  const router = useRouter()
  const tenant = params.tenant

  useEffect(() => {
    router.replace(`/shop/${tenant}/admin/rapporten/overzicht`)
  }, [tenant, router])

  return (
    <div className="flex min-h-[320px] items-center justify-center">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-gray-200 border-t-blue-500" />
    </div>
  )
}