'use client'

import type { AdminHamburgerItem } from '@/lib/admin-hamburger-modules'
import { adminHamburgerItemShowsNewBadge } from '@/lib/admin-hamburger-modules'
import { useLanguage } from '@/i18n'

export function AdminHamburgerItemLabel({ item }: { item: AdminHamburgerItem }) {
  const { t } = useLanguage()
  const showNew = adminHamburgerItemShowsNewBadge(item.id)
  return (
    <span>
      {item.labelKey ? t(item.labelKey) : item.label}
      {showNew ? (
        <span className="ml-1 text-[11px] font-normal text-red-600">
          {t('adminHamburger.badgeNew')}
        </span>
      ) : null}
    </span>
  )
}