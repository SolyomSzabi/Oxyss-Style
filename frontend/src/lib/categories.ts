import { useCallback } from 'react'

import type { Appointment, Service, ServiceCategory } from '../api/types.ts'
import { useApi } from './useApi.ts'

type Booked = Partial<Pick<Appointment, 'service_ids' | 'service_id'>>

export const CATEGORY_ORDER: ServiceCategory[] = ['men', 'women', 'children']

/** The category of a booking: that of its first service. Null when that service is unknown. */
export function categoryOf(appointment: Booked, services: Service[] | null): ServiceCategory | null {
  const first = appointment.service_ids?.[0] ?? appointment.service_id
  return services?.find((service) => service.id === first)?.category ?? null
}

/** `categoryOf` over the public service list (active services; others show uncoloured). */
export function useCategoryOf() {
  const { data } = useApi<Service[]>('/services')
  return useCallback((appointment: Booked) => categoryOf(appointment, data), [data])
}

/** Before, during or after the appointment, by the shop's local clock. */
export function timing(
  appointment: Pick<Appointment, 'date' | 'time' | 'end_time'>,
  now: { date: string; time: string },
): 'past' | 'now' | 'future' {
  const at = `${now.date} ${now.time}`
  if (`${appointment.date} ${appointment.end_time}` <= at) return 'past'
  return `${appointment.date} ${appointment.time}` <= at ? 'now' : 'future'
}
