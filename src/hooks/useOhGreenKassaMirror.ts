'use client'

import { useEffect } from 'react'
import { OH_GREEN_MIRROR_PULL_EVENT } from '@/lib/kassa-oh-green-multi-sync'

export type UseOhGreenKassaMirrorArgs = {
  enabled: boolean
  tenant: string
  pullFromServer: () => void
}

/**
 * Oh Green tweede kassa: alleen pull (poll + events staan in kassa page).
 * Open tafelmand naar Supabase alleen bij parkeren, qty-wijziging, verplaatsen, wissen — niet bij elke karwijziging.
 */
export function useOhGreenKassaMirror({
  enabled,
  tenant,
  pullFromServer,
}: UseOhGreenKassaMirrorArgs): void {
  useEffect(() => {
    if (!enabled) return
    pullFromServer()
  }, [enabled, tenant, pullFromServer])

  useEffect(() => {
    if (!enabled) return
    const onPull = (event: Event) => {
      const detail = (event as CustomEvent<{ tenantSlug?: string }>).detail
      if (detail?.tenantSlug && detail.tenantSlug !== tenant) return
      pullFromServer()
    }
    window.addEventListener(OH_GREEN_MIRROR_PULL_EVENT, onPull)
    return () => window.removeEventListener(OH_GREEN_MIRROR_PULL_EVENT, onPull)
  }, [enabled, tenant, pullFromServer])
}