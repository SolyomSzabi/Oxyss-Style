import { useEffect, useState } from 'react'

import { api } from './api.js'

/**
 * Which services each barber offers, as { [barberId]: Set of service ids }, loaded once from
 * the public GET /barbers/{id}/services. Only an admin can move a booking to another barber,
 * so nothing is fetched unless `enabled`. A barber whose list failed to load is left out
 * (and counts as "does not offer" until it loads).
 */
export function useBarberOffers(barbers, enabled) {
  const [offers, setOffers] = useState({})
  const ids = (barbers ?? []).map((barber) => barber.id).join(',')

  useEffect(() => {
    if (!enabled || !ids) return undefined
    let cancelled = false
    Promise.all(
      ids.split(',').map((id) =>
        api(`/barbers/${encodeURIComponent(id)}/services`).then(
          (list) => [id, new Set(list.map((service) => service.id))],
          () => null,
        ),
      ),
    ).then((entries) => {
      if (!cancelled) setOffers(Object.fromEntries(entries.filter(Boolean)))
    })
    return () => {
      cancelled = true
    }
  }, [enabled, ids])

  return offers
}
