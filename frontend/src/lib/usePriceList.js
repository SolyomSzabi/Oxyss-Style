import { useEffect, useState } from 'react'

import { api } from './api.js'
import { prefetched } from './prefetched.js'

/** Where each barber's own services and prices are. */
export function priceListPaths(barbers) {
  return barbers.map(({ id }) => `/barbers/${encodeURIComponent(id)}/services`)
}

async function loadPriceList() {
  const [services, barbers] = await Promise.all([api('/services'), api('/barbers')])
  // All or nothing: a list without one barber's prices would mislead.
  const lists = await Promise.all(priceListPaths(barbers).map((path) => api(path)))
  return combine(services, barbers, lists)
}

/** The price list from prefetched answers, or null if any of them is missing. */
export function prefetchedPriceList() {
  const services = prefetched('/services')
  const barbers = prefetched('/barbers')
  const lists = barbers && priceListPaths(barbers).map((path) => prefetched(path))
  return services && lists?.every(Boolean) ? combine(services, barbers, lists) : null
}

function combine(services, barbers, lists) {
  return {
    barbers,
    services: services
      .map((service) => {
        const offers = {}
        lists.forEach((list, index) => {
          const own = list.find((s) => s.id === service.id)
          if (own) offers[barbers[index].id] = { price: own.price, minutes: own.duration_minutes }
        })
        return { ...service, offers }
      })
      // Nobody does it, so nobody can book it.
      .filter((service) => Object.keys(service.offers).length > 0),
  }
}

/**
 * The services with what each barber charges: { data: { barbers, services }, error, loading },
 * where service.offers is { [barberId]: { price, minutes } }, without barbers who don't do it.
 */
export function usePriceList() {
  const [result, setResult] = useState(() => {
    const data = prefetchedPriceList()
    return { data, error: null, loading: !data }
  })

  useEffect(() => {
    let cancelled = false
    loadPriceList().then(
      (data) => !cancelled && setResult({ data, error: null, loading: false }),
      (error) => !cancelled && setResult({ data: null, error, loading: false }),
    )
    return () => {
      cancelled = true
    }
  }, [])

  return result
}
