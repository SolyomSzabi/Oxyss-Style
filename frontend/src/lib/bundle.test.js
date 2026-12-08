import { describe, expect, it } from 'vitest'

import { MAX_SERVICES, bundleTotals, parseServiceIds, pickServices, serviceIdsOf, serviceQuery } from './bundle.js'

const LIST = [
  { id: 'cut', price: 60, duration_minutes: 30 },
  { id: 'color', price: 100, duration_minutes: 60 },
  { id: 'beard', price: 30, duration_minutes: 15 },
]

describe('bundle helpers', () => {
  it('sums duration and price', () => {
    expect(bundleTotals(LIST)).toEqual({ duration: 105, price: 190 })
    expect(bundleTotals([])).toEqual({ duration: 0, price: 0 })
  })

  it('reads ids from the URL and rejects duplicates or too many', () => {
    expect(parseServiceIds('cut,color')).toEqual(['cut', 'color'])
    expect(parseServiceIds(null)).toEqual([])
    expect(parseServiceIds('cut,cut')).toEqual([])
    expect(parseServiceIds(Array(MAX_SERVICES + 1).fill('x').map((x, i) => x + i).join(','))).toEqual([])
  })

  it('picks the services in the list order, only if all exist', () => {
    expect(pickServices(LIST, ['beard', 'cut']).map((s) => s.id)).toEqual(['cut', 'beard'])
    expect(pickServices(LIST, ['cut', 'gone'])).toBeNull()
    expect(pickServices(undefined, ['cut'])).toBeNull()
    expect(pickServices(LIST, [])).toBeNull()
  })

  it('builds the availability query and reads old single-service appointments', () => {
    expect(serviceQuery(['cut', 'color'])).toBe('service_id=cut&service_id=color')
    expect(serviceIdsOf({ service_id: 'cut' })).toEqual(['cut'])
    expect(serviceIdsOf({ service_id: 'cut', service_ids: ['cut', 'color'] })).toEqual(['cut', 'color'])
  })
})
