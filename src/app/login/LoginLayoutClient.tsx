'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { isRetailKassaLoginNextPath } from '@/lib/retail-kassa-login-osk'
import { LoginAzertyOskShell } from '@/app/login/LoginAzertyOskShell'

function LoginLayoutClientInner({ children }: { children: React.ReactNode }) {
  const searchParams = useSearchParams()
  const next = searchParams.get('next')
  if (isRetailKassaLoginNextPath(next)) {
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