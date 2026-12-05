'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import {
  isRetailKassaLoginNextPath,
  readRetailKassaLoginNextFromWindow,
} from '@/lib/retail-kassa-login-osk'
import { LoginAzertyOskShell } from '@/app/login/LoginAzertyOskShell'
import { useState } from 'react'

function LoginLayoutClientInner({ children }: { children: React.ReactNode }) {
  const searchParams = useSearchParams()
  const next = searchParams.get('next')
  const [bootRetailOsk] = useState(() => readRetailKassaLoginNextFromWindow())
  const retailOsk =
    bootRetailOsk || isRetailKassaLoginNextPath(next)
  if (retailOsk) {
    return <LoginAzertyOskShell>{children}</LoginAzertyOskShell>
  }
  return <>{children}</>
}

export function LoginLayoutClient({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={children}>
      <LoginLayoutClientInner>{children}</LoginLayoutClientInner>
    </Suspense>
  )
}