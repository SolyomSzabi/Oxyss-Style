import { SHOP_TIME_ZONE } from './hours.js'

// How far ahead customers can book; must match BOOKING_HORIZON_DAYS in the backend.
export const BOOKING_HORIZON_DAYS = 60

/** Today's date in the shop's time zone, as YYYY-MM-DD. */
export function shopToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: SHOP_TIME_ZONE }).format(now)
}

/** YYYY-MM-DD plus `days` (calendar arithmetic, no time zones involved). */
export function addDays(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + days))
  return date.toISOString().slice(0, 10)
}

export function monthOf(isoDate) {
  return isoDate.slice(0, 7)
}

export function addMonths(month, delta) {
  const [y, m] = month.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1 + delta, 1))
  return date.toISOString().slice(0, 7)
}

/** The weeks of a month as rows of 7 cells (Monday first); empty cells are null. */
export function monthGrid(month) {
  const [y, m] = month.split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1, 1))
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const lead = (first.getUTCDay() + 6) % 7
  const cells = [
    ...Array(lead).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`),
  ]
  while (cells.length % 7) cells.push(null)
  const weeks = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

/** A date formatted for people, e.g. "miercuri, 3 decembrie". */
export function formatDay(isoDate, locale, options = { weekday: 'long', day: 'numeric', month: 'long' }) {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)))
}

/** Short weekday names, Monday first. */
export function weekdayNames(locale) {
  // 2024-01-01 was a Monday.
  return Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 1 + i))),
  )
}

/** The current time in the shop's time zone, as HH:MM. */
export function shopNowTime(now = new Date()) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: SHOP_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now)
}
