'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/** Vysion Music verwijderd — oude links naar kassa of admin. */
export default function VysionMusicRemovedRedirect({ params }: { params: { tenant: string } }) {
  const router = useRouter()

  useEffect(() => {
    router.replace(`/shop/${params.tenant}/admin/kassa`)
  }, [params.tenant, router])

  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#3C4D6B] border-t-transparent" />
    </div>
  )
}