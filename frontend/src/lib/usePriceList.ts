import { useEffect, useState } from 'react'

import type { Answer, Barber, Service } from '../api/types.ts'
import { api } from './api.ts'
import { prefetched } from './prefetched.ts'

/** A service with what each barber charges for it; barbers who don't do it are missing. */
export interface PricedService extends Service {
  offers: Partial<Record<string, { price: number; minutes: number }>>
}

export interface PriceList {
  barbers: Barber[]
  services: PricedService[]
}

type BarberServices = Answer<'/barbers/{barber_id}/services'>

/** Where each barber's own services and prices are. */
export function priceListPaths(barbers: Barber[]) {
  return barbers.map(({ id }) => `/barbers/${encodeURIComponent(id)}/services`)
}

async function loadPriceList(): Promise<PriceList> {
  const [services, barbers] = await Promise.all([
    api<Answer<'/services'>>('/services'),
    api<Answer<'/barbers'>>('/barbers'),
  ])
  // All or nothing: a list without one barber's prices would mislead.
  const lists = await Promise.all(priceListPaths(barbers).map((path) => api<BarberServices>(path)))
  return combine(services, barbers, lists)
}

/** The price list from prefetched answers, or null if any of them is missing. */
export function prefetchedPriceList(): PriceList | null {
  const services = prefetched<Answer<'/services'>>('/services')
  const barbers = prefetched<Answer<'/barbers'>>('/barbers')
  const lists = barbers && priceListPaths(barbers).map((path) => prefetched<BarberServices>(path))
  return services && barbers && lists?.every((list) => list !== null) ? combine(services, barbers, lists) : null
}

function combine(services: Service[], barbers: Barber[], lists: BarberServices[]): PriceList {
  return {
    barbers,
    services: services
      .map((service) => {
        const offers: PricedService['offers'] = {}
        barbers.forEach((barber, index) => {
          const own = lists[index]?.find((s) => s.id === service.id)
          if (own) offers[barber.id] = { price: own.price, minutes: own.duration_minutes }
        })
        return { ...service, offers }
      })
      // Nobody does it, so nobody can book it.
      .filter((service) => Object.keys(service.offers).length > 0),
  }
}

/** The services with what each barber charges. */
export function usePriceList() {
  const [result, setResult] = useState<{ data: PriceList | null; error: unknown; loading: boolean }>(() => {
    const data = prefetchedPriceList()
    return { data, error: null, loading: !data }
  })

  useEffect(() => {
    let cancelled = false
    loadPriceList().then(
      (data) => !cancelled && setResult({ data, error: null, loading: false }),
      (error: unknown) => !cancelled && setResult({ data: null, error, loading: false }),
    )
    return () => {
      cancelled = true
    }
  }, [])

  return result
}
