import type { Appointment, Service } from '../api/types.ts'

/*
  Several services in one booking: one stylist does them one after the other, in one slot.
  Duration and price are the sums; the server computes the real values (backend
  catalog.Bundle) and has the last word, including the after-hours price.
*/

// Same as MAX_SERVICES_PER_BOOKING in backend/app/models/appointments.py.
export const MAX_SERVICES = 4

/** Total duration (minutes) and price of the chosen services. */
export function bundleTotals(services: Pick<Service, 'duration_minutes' | 'price'>[]) {
  return services.reduce(
    (sum, s) => ({ duration: sum.duration + s.duration_minutes, price: sum.price + s.price }),
    { duration: 0, price: 0 },
  )
}

/** Ids from a URL value like "cut,color" (or an old ?service=cut link); empty for a
    missing or malformed value. */
export function parseServiceIds(value: string | null): string[] {
  if (!value) return []
  const ids = value.split(',').filter(Boolean)
  if (ids.length > MAX_SERVICES || new Set(ids).size !== ids.length) return []
  return ids
}

/** The chosen services in the list's own order, or null unless every id is in the list. */
export function pickServices(list: Service[] | null, ids: string[]): Service[] | null {
  if (!list || !ids.length) return null
  const chosen = list.filter((s) => ids.includes(s.id))
  return chosen.length === ids.length ? chosen : null
}

/** Query string for the availability API: service_id=a&service_id=b */
export function serviceQuery(ids: string[]) {
  return ids.map((id) => `service_id=${encodeURIComponent(id)}`).join('&')
}

/** Ids of an appointment; ones booked before bundles only have service_id. */
export function serviceIdsOf(appointment: Pick<Appointment, 'service_id'> & { service_ids?: string[] }) {
  return appointment.service_ids?.length ? appointment.service_ids : [appointment.service_id]
}
