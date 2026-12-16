import { describe, expect, it } from 'vitest'

import type { Appointment, Block, Break } from '../api/types.ts'
import { daySummary } from './daySummary.ts'

const DATE = '2026-12-02' // a Wednesday, open 9-19
const booking = (time: string, end_time: string, over: Partial<Appointment> = {}) =>
  ({ barber_id: 'a', date: DATE, time, end_time, price: 60, status: 'confirmed', ...over }) as Appointment
const summary = (over: Partial<Parameters<typeof daySummary>[0]> = {}) =>
  daySummary({
    date: DATE,
    now: { date: '2026-12-01', time: '12:00' },
    barberIds: ['a'],
    appointments: [],
    breaks: [],
    blocks: [],
    ...over,
  })

describe('daySummary', () => {
  it('counts bookings and money, without cancelled ones and no-shows', () => {
    const result = summary({
      appointments: [
        booking('10:00', '10:30'),
        booking('11:00', '11:30', { status: 'no_show' }),
        booking('12:00', '12:30', { status: 'cancelled' }),
        booking('13:00', '13:30', { barber_id: 'b' }),
      ],
    })
    expect(result).toMatchObject({ bookings: 2, left: 1, revenue: 60 })
  })

  it('takes bookings and breaks off the opening hours, overlaps once', () => {
    expect(summary().freeMinutes).toBe(600)
    const breaks = [{ barber_id: 'a', date: DATE, start_time: '10:15', end_time: '11:00' }] as Break[]
    expect(summary({ appointments: [booking('10:00', '10:30')], breaks }).freeMinutes).toBe(540)
    // Before opening or after closing nothing is taken off.
    expect(summary({ appointments: [booking('19:00', '20:00'), booking('08:00', '08:30')] }).freeMinutes).toBe(600)
  })

  it('adds up the barbers shown, leaving out one who is off', () => {
    const blocks = [{ start_date: DATE, end_date: DATE, barber_id: 'b', service_id: null, category: null }] as Block[]
    expect(summary({ barberIds: ['a', 'b'] }).freeMinutes).toBe(1200)
    expect(summary({ barberIds: ['a', 'b'], blocks }).freeMinutes).toBe(600)
  })

  it('counts from now today, and has no free time once the day is over or closed', () => {
    const appointments = [booking('10:00', '10:30'), booking('18:30', '19:00')]
    expect(summary({ now: { date: DATE, time: '18:00' }, appointments })).toMatchObject({ left: 1, freeMinutes: 30 })
    expect(summary({ now: { date: DATE, time: '19:30' } }).freeMinutes).toBeNull()
    expect(summary({ now: { date: '2026-12-03', time: '08:00' } }).freeMinutes).toBeNull()
    expect(summary({ date: '2026-12-06' }).freeMinutes).toBeNull() // Sunday
  })
})
