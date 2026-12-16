'use client'

import { SalesReportMonthClient } from '@/components/sales-report/SalesReportMonthClient'

export default function VerkooprapportMaandPage({ params }: { params: { tenant: string } }) {
  return <SalesReportMonthClient tenant={params.tenant} />
}