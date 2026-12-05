import type { Metadata } from 'next'
import { LoginLayoutClient } from '@/app/login/LoginLayoutClient'

export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <LoginLayoutClient>{children}</LoginLayoutClient>
}
