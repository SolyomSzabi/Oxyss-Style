/*
  Where staff may drop an appointment. The backend enforces the same rules
  (services/appointments.py move_appointment, schedule.staff_move_slot) and has the last
  word; this only decides what the screen accepts and which reason it shows when it refuses.
*/
import { blocksFor, dayHours, toMinutes } from './timeline.js'

const OPEN = ['pending', 'confirmed']
// Statuses that occupy the calendar; must match BUSY_STATUSES in the backend.
const BUSY = ['pending', 'confirmed', 'completed', 'no_show']

const key = (date, minutes) => `${date} ${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

/** Whether the appointment is already over or running, by the shop-local `now` { date, time }. */
export function hasStarted(appointment, now) {
  return `${appointment.date} ${appointment.time}` <= `${now.date} ${now.time}`
}

/** Whether the appointment ended: shown as "past" and dimmed. */
export function isPast(appointment, now) {
  return `${appointment.date} ${appointment.end_time}` <= `${now.date} ${now.time}`
}

/**
 * Whether this account may pick the appointment up: an own one (any, for an admin) that is
 * pending or confirmed and has not started.
 */
export function canDrag(appointment, account, now) {
  if (!account) return false
  if (!account.is_admin && appointment.barber_id !== account.barber_id) return false
  return OPEN.includes(appointment.status) && !hasStarted(appointment, now)
}

function overlaps(startA, endA, startB, endB) {
  return startA < endB && endA > startB
}

/**
 * Whether `appointment` may be dropped at `target` = { barberId, date, minute } (minute
 * since midnight, already snapped). Returns { ok: true } or { ok: false, reason } with
 * reason one of 'notYourColumn', 'notOffered', 'past', 'outsideHours', 'blocked', 'break',
 * 'notFree'.
 *
 * ctx: {
 *   account, now: { date, time },
 *   appointments,  // everything loaded for the day (the booking itself is ignored)
 *   breaks, blocks,
 *   services,      // GET /services: id, category, after_hours_price
 *   offers,        // { [barberId]: Set of service ids } (only needed for admins)
 *   activeBarbers, // Set of barber ids that take bookings
 * }
 */
export function canDrop(appointment, target, ctx) {
  const { account, now, appointments = [], breaks = [], blocks = [], services = [] } = ctx
  const { barberId, date, minute } = target
  const duration = appointment.duration_minutes
  const end = minute + duration

  if (!account) return { ok: false, reason: 'notYourColumn' }
  if (!account.is_admin && barberId !== account.barber_id) return { ok: false, reason: 'notYourColumn' }
  if (ctx.activeBarbers && !ctx.activeBarbers.has(barberId)) return { ok: false, reason: 'notOffered' }
  if (barberId !== appointment.barber_id && !ctx.offers?.[barberId]?.has(appointment.service_id)) {
    return { ok: false, reason: 'notOffered' }
  }

  if (key(date, minute) <= `${now.date} ${now.time}`) return { ok: false, reason: 'past' }

  const service = services.find((s) => s.id === appointment.service_id)
  const afterHours = service ? service.after_hours_price != null : appointment.after_hours
  const hours = dayHours(date)
  if (!hours || minute < hours.open || end > (afterHours ? hours.afterEnd : hours.close)) {
    return { ok: false, reason: 'outsideHours' }
  }

  const { wholeDay, hints } = blocksFor(date, barberId, blocks)
  const category = service?.category
  const hit =
    wholeDay ??
    hints.find((b) => (b.service_id == null || b.service_id === appointment.service_id) && (b.category == null || b.category === category))
  if (hit) return { ok: false, reason: 'blocked' }

  for (const item of breaks) {
    if (item.barber_id !== barberId || item.date !== date) continue
    if (overlaps(minute, end, toMinutes(item.start_time), toMinutes(item.end_time))) {
      return { ok: false, reason: 'break' }
    }
  }

  for (const other of appointments) {
    if (other.id === appointment.id || other.barber_id !== barberId || other.date !== date) continue
    if (!BUSY.includes(other.status)) continue
    if (overlaps(minute, end, toMinutes(other.time), toMinutes(other.end_time))) {
      return { ok: false, reason: 'notFree' }
    }
  }
  return { ok: true }
}

/**
 * The barber columns a picked-up appointment may be dropped in: only the own column for a
 * barber; for an admin every active barber who offers the service (and the current one).
 * ctx: { account, offers, activeBarbers } as for canDrop.
 */
export function dropTargets(appointment, ctx) {
  const { account, offers, activeBarbers } = ctx
  if (!account) return []
  if (!account.is_admin) return appointment.barber_id === account.barber_id ? [appointment.barber_id] : []
  return [...(activeBarbers ?? [])].filter(
    (id) => id === appointment.barber_id || offers?.[id]?.has(appointment.service_id),
  )
}
