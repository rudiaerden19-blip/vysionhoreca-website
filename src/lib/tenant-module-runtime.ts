import type { TenantModuleId } from '@/lib/tenant-modules'

export type TenantModuleAccess = Record<TenantModuleId, boolean>

/** Kassa: 3s-poll voor webshop `new`orders. */
export function tenantShouldPollWebshopNewOrders(access: TenantModuleAccess): boolean {
  return !!access['online-bestellingen']
}

/** Kassa: reserverings-poll + alarm. */
export function tenantShouldPollReservations(access: TenantModuleAccess): boolean {
  return !!access.reservaties
}
