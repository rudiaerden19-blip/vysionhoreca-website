'use client'

import { OmzetPaymentsPanel } from '@/components/omzet/OmzetPaymentsPanel'
import { useLanguage } from '@/i18n'

export function SalesReportMonthClient({ tenant }: { tenant: string }) {
  const { t } = useLanguage()

  return (
    <div className="sales-report-page min-h-full bg-[#f3f4f6] px-2 py-5 sm:px-4 sm:py-7 print:bg-white print:px-2 md:-mx-2 md:px-4">
      <div className="mx-auto w-full max-w-[min(100%,1760px)]">
        <div className="flex flex-wrap items-start justify-between gap-4 print:hidden">
          <h1 className="text-2xl font-semibold tracking-tight text-[#111827]">
            {t('salesReportMonth.title')}
          </h1>
        </div>

        <div className="mt-6 rounded-sm border border-[#e5e7eb] bg-white shadow-sm print:border-0 print:shadow-none">
          <OmzetPaymentsPanel tenantSlug={tenant} appearance="salesReport" />
        </div>
      </div>
    </div>
  )
}