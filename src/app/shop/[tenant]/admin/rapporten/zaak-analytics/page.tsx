'use client'

import { ZaakAnalyticsClient } from '@/components/zaak-analytics/ZaakAnalyticsClient'
import { useLanguage } from '@/i18n'

export default function ZaakAnalyticsPage({ params }: { params: { tenant: string } }) {
  const { t } = useLanguage()
  return (
    <div>
      <h1 className="sr-only">{t('adminHamburger.items.sm_rpt_zaak_analytics')}</h1>
      <ZaakAnalyticsClient tenant={params.tenant} />
    </div>
  )
}