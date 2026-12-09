'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useLanguage } from '@/i18n'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { t } = useLanguage()
  const menuTrans = (key: string) => t(`dashboard.${key}`)

  const externalLinks = [
    { name: menuTrans('reports'), href: 'https://frituurnolim.vercel.app/rapporten' },
    { name: menuTrans('accounting'), href: 'https://frituurnolim.vercel.app/boekhouding' },
    { name: menuTrans('account'), href: 'https://frituurnolim.vercel.app/mijn-account' },
  ]

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-5xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="font-bold text-gray-900">
            Vysion
          </Link>
          <nav className="flex flex-wrap gap-4 text-sm">
            <Link
              href="/dashboard"
              className={pathname === '/dashboard' ? 'text-accent font-semibold' : 'text-gray-600 hover:text-gray-900'}
            >
              {menuTrans('overview')}
            </Link>
            {externalLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-gray-600 hover:text-gray-900"
              >
                {item.name}
              </a>
            ))}
          </nav>
        </div>
      </header>
      <main>{children}</main>
    </div>
  )
}