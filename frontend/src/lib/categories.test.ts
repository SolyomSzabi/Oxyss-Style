import { describe, expect, it } from 'vitest'

import type { Service } from '../api/types.ts'
import { categoryOf, timing } from './categories.ts'

const SERVICES = [
  { id: 'cut', category: 'men' },
  { id: 'color', category: 'women' },
] as Service[]

describe('categoryOf', () => {
  it('takes the first service of a bundle', () => {
    expect(categoryOf({ service_ids: ['color', 'cut'] }, SERVICES)).toBe('women')
  })

  it('falls back to service_id, and to null for a service that is not listed', () => {
    expect(categoryOf({ service_id: 'cut' }, SERVICES)).toBe('men')
    expect(categoryOf({ service_ids: ['retired'] }, SERVICES)).toBeNull()
    expect(categoryOf({ service_ids: ['cut'] }, null)).toBeNull()
  })
})

describe('timing', () => {
  const at = (time: string, date = '2026-12-02') => timing({ date: '2026-12-02', time: '10:00', end_time: '10:30' }, { date, time })

  it('is under way from its start until just before its end', () => {
    expect([at('09:59'), at('10:00'), at('10:29'), at('10:30')]).toEqual(['future', 'now', 'now', 'past'])
  })

  it('looks at the day first', () => {
    expect(at('10:10', '2026-12-01')).toBe('future')
    expect(at('08:00', '2026-12-03')).toBe('past')
  })
})
