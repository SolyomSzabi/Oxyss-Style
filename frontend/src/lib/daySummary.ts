import type { Appointment, Block, Break } from '../api/types.ts'
import { blocksFor, dayHours, toMinutes } from './timeline.js'

interface Day {
  date: string
  now: { date: string; time: string }
  /** The barbers shown; free time counts their columns only. */
  barberIds: string[]
  appointments: Appointment[]
  breaks: Break[]
  blocks: Block[]
}

/** Minutes of [from, to) that no interval covers; the intervals may overlap. */
function uncovered(from: number, to: number, intervals: [number, number][]) {
  let free = 0
  let reached = from
  for (const [start, end] of [...intervals].sort((a, b) => a[0] - b[0])) {
    if (start > reached) free += Math.min(start, to) - reached
    reached = Math.max(reached, end)
    if (reached >= to) return free
  }
  return free + to - reached
}

/**
 * A day at a glance: `bookings` (not cancelled), `left` of them not yet over, `revenue`
 * (without no-shows) and `freeMinutes` within opening hours. Today's free time counts from
 * now; a day that is over or closed has none (null).
 */
export function daySummary({ date, now, barberIds, appointments, breaks, blocks }: Day) {
  const shown = new Set(barberIds)
  const booked = appointments.filter((a) => shown.has(a.barber_id) && a.status !== 'cancelled')
  const over = (a: Appointment) => `${a.date} ${a.end_time}` <= `${now.date} ${now.time}`

  const hours = dayHours(date)
  const from = hours && Math.max(hours.open, date === now.date ? toMinutes(now.time) : 0)
  let freeMinutes: number | null = null
  if (hours && from !== null && date >= now.date && from < hours.close) {
    freeMinutes = 0
    for (const id of barberIds) {
      if (blocksFor(date, id, blocks).wholeDay) continue
      const busy = [
        ...booked.filter((a) => a.barber_id === id).map((a) => [toMinutes(a.time), toMinutes(a.end_time)]),
        ...breaks
          .filter((b) => b.barber_id === id && b.date === date)
          .map((b) => [toMinutes(b.start_time), toMinutes(b.end_time)]),
      ] as [number, number][]
      freeMinutes += uncovered(from, hours.close, busy)
    }
  }

  return {
    bookings: booked.length,
    left: booked.filter((a) => a.status !== 'no_show' && a.status !== 'completed' && !over(a)).length,
    revenue: booked.filter((a) => a.status !== 'no_show').reduce((sum, a) => sum + a.price, 0),
    freeMinutes,
  }
}
