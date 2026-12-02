import { describe, expect, it } from 'vitest'

import { filterAppointments, groupBy, sortAppointments } from './appointmentList.js'

const make = (id, date, time, status = 'confirmed', barber_name = 'Amy') => ({ id, date, time, status, barber_name })

describe('appointment list helpers', () => {
  const items = [
    make('a', '2026-12-03', '10:00'),
    make('b', '2026-12-02', '15:00', 'cancelled'),
    make('c', '2026-12-02', '09:00', 'completed'),
    make('d', '2026-12-02', '09:00', 'pending', 'Bob'),
  ]

  it('hides cancelled appointments unless asked', () => {
    expect(filterAppointments(items).map((i) => i.id)).toEqual(['a', 'c', 'd'])
    expect(filterAppointments(items, { showCancelled: true })).toHaveLength(4)
  })

  it('shows a picked status even when it is cancelled', () => {
    expect(filterAppointments(items, { status: 'cancelled' }).map((i) => i.id)).toEqual(['b'])
    expect(filterAppointments(items, { status: 'pending' }).map((i) => i.id)).toEqual(['d'])
  })

  it('sorts by date, time, then barber, without changing the input', () => {
    const sorted = sortAppointments(items)
    expect(sorted.map((i) => i.id)).toEqual(['c', 'd', 'b', 'a'])
    expect(items[0].id).toBe('a')
  })

  it('groups in first-seen order', () => {
    const groups = groupBy(sortAppointments(items), (i) => i.date)
    expect(groups.map((g) => [g.key, g.items.length])).toEqual([
      ['2026-12-02', 3],
      ['2026-12-03', 1],
    ])
  })
})
