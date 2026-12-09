'use client'

import dynamic from 'next/dynamic'

export const KassaFloorPlan = dynamic(() => import('@/components/KassaFloorPlan'), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25" aria-hidden>
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#3C4D6B] border-t-transparent" />
    </div>
  ),
})
export const KassaReservationsView = dynamic(() => import('@/components/KassaReservationsView'), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25" aria-hidden>
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#3C4D6B] border-t-transparent" />
    </div>
  ),
})

