'use client'

import { SalesReportClient } from '@/components/sales-report/SalesReportClient'

export default function VerkooprapportPage({ params }: { params: { tenant: string } }) {
  return <SalesReportClient tenant={params.tenant} />
}