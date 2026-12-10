import { useEffect, useState } from 'react'

import type { Answer, Barber } from '../api/types.ts'
import { api } from './api.ts'

/**
 * Which services each barber offers, as { [barberId]: Set of service ids }, loaded once from
 * the public GET /barbers/{id}/services. Only an admin can move a booking to another barber,
 * so nothing is fetched unless `enabled`. A barber whose list failed to load is left out
 * (and counts as "does not offer" until it loads).
 */
export function useBarberOffers(barbers: Barber[] | null | undefined, enabled: boolean) {
  const [offers, setOffers] = useState<Record<string, Set<string>>>({})
  const ids = (barbers ?? []).map((barber) => barber.id).join(',')

  useEffect(() => {
    if (!enabled || !ids) return undefined
    let cancelled = false
    Promise.all(
      ids.split(',').map((id) =>
        api<Answer<'/barbers/{barber_id}/services'>>(`/barbers/${encodeURIComponent(id)}/services`).then(
          (list) => [id, new Set(list.map((service) => service.id))] as const,
          () => null,
        ),
      ),
    ).then((entries) => {
      if (!cancelled) setOffers(Object.fromEntries(entries.filter((entry) => entry !== null)))
    })
    return () => {
      cancelled = true
    }
  }, [enabled, ids])

  return offers
}
