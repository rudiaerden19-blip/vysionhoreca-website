'use client'

import Link from 'next/link'
import { useLanguage } from '@/i18n'

/** Legacy `/dashboard` — gebruik shop-admin onder `/shop/{tenant}/admin`. */
export default function DashboardPage() {
  const { t } = useLanguage()
  return (
    <div className="max-w-lg mx-auto py-16 px-4 text-center">
      <h1 className="text-2xl font-bold text-gray-900 mb-3">{t('dashboardPage.title')}</h1>
      <p className="text-gray-600 mb-8">{t('login.selectBusiness')}</p>
      <Link
        href="/login"
        className="inline-flex items-center justify-center rounded-xl bg-gray-900 text-white font-medium px-6 py-3 hover:bg-black"
      >
        {t('nav.login')}
      </Link>
    </div>
  )
}