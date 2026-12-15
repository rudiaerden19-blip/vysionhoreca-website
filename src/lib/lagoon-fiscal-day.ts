/**
 * The Lagoon — één fiscale dag-definitie voor Z-rapport, omzet, verkoop per medewerker.
 * Andere tenants: ongewijzigd via tenant-business-day.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { isTheLagoonTenant } from '@/lib/lagoon-kitchen-screen'
import {
  lagoonStaffSalesBusinessDay,
  lagoonStaffSalesOpeningHours,
} from '@/lib/lagoon-staff-sales'
import {
  businessDayForOrder,
  fetchOpeningHoursForTenant,
  orderReportDateForShift,
  type ShiftReportClose,
  type TenantHourRow,
} from '@/lib/tenant-business-day'
import { getOpeningHours, type OpeningHour } from '@/lib/admin-api-shop-hours'

export async function fetchTenantFiscalOpeningHours(
  client: SupabaseClient,
  tenantSlug: string,
): Promise<TenantHourRow[]> {
  if (isTheLagoonTenant(tenantSlug)) return lagoonStaffSalesOpeningHours()
  return fetchOpeningHoursForTenant(client, tenantSlug)
}

/** Op welke kalenderdatum (shift-dag) hoort deze bon voor rapporten/omzet. */
export function resolveTenantFiscalDay(
  tenantSlug: string,
  createdAt: string,
  hours: TenantHourRow[],
): string | null {
  if (isTheLagoonTenant(tenantSlug)) {
    return lagoonStaffSalesBusinessDay(createdAt, hours)
  }
  return businessDayForOrder(createdAt, hours)
}

export function orderCountsForTenantFiscalDate(
  tenantSlug: string,
  createdAt: string,
  dateYmd: string,
  hours: TenantHourRow[],
): boolean {
  return resolveTenantFiscalDay(tenantSlug, createdAt, hours) === dateYmd
}

/** Z-rapport / maandoverzicht: fiscale rapportdatum per bon (Lagoon = Hub-shift). */
export function resolveOrderReportDateForZ(
  tenantSlug: string,
  createdAt: string,
  hours: TenantHourRow[],
  shifts: ShiftReportClose[] = [],
): string | null {
  if (isTheLagoonTenant(tenantSlug)) {
    return lagoonStaffSalesBusinessDay(createdAt, hours)
  }
  if (shifts.length) return orderReportDateForShift(createdAt, hours, shifts)
  return businessDayForOrder(createdAt, hours)
}

export function fiscalOpeningHoursFromDb(
  tenantSlug: string,
  dbHours: TenantHourRow[] | OpeningHour[],
): TenantHourRow[] {
  if (isTheLagoonTenant(tenantSlug)) return lagoonStaffSalesOpeningHours()
  return dbHours as TenantHourRow[]
}

export async function getOpeningHoursForFiscalReports(
  tenantSlug: string,
  signal?: AbortSignal,
): Promise<TenantHourRow[]> {
  if (isTheLagoonTenant(tenantSlug)) return lagoonStaffSalesOpeningHours()
  const rows = await getOpeningHours(tenantSlug, signal)
  return rows as TenantHourRow[]
}