/*
  Geometry of the staff day timeline: which hours a day shows, where a minute sits on the
  screen and which parts of a barber's column are not bookable. Pure functions; times are
  minutes since midnight in shop time, dates are 'YYYY-MM-DD'.
*/
import { AFTER_HOURS, OPENING_HOURS } from './hours.js'

export const PX_PER_MIN = 2
export const SNAP_MIN = 5
export const GRID_MIN = 15
const HOUR = 60
// Closed days (Sunday) still get a sensible empty grid.
const DEFAULT_RANGE = [9 * HOUR, 19 * HOUR]

/** 'HH:MM' -> minutes since midnight. */
export function toMinutes(time) {
  const [h, m] = time.split(':').map(Number)
  return h * HOUR + m
}

/** Minutes since midnight -> 'HH:MM'. */
export function toTime(minutes) {
  const h = Math.floor(minutes / HOUR)
  const m = minutes % HOUR
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** 0 = Monday ... 6 = Sunday. */
export function weekdayOf(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number)
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
}

/** The opening hours of a day in minutes: { open, close, afterEnd } or null when closed. */
export function dayHours(isoDate) {
  const weekday = weekdayOf(isoDate)
  const opening = OPENING_HOURS[weekday]
  if (!opening) return null
  const after = AFTER_HOURS[weekday]
  return { open: opening[0] * HOUR, close: opening[1] * HOUR, afterEnd: after[1] * HOUR }
}

/**
 * The span the grid shows, in whole hours: opening hours plus the after-hours window,
 * stretched to include any of `appointments` (items with `time` and `end_time`) outside it.
 * Returns { start, end, hours } where `hours` is dayHours() (null on a closed day).
 */
export function dayRange(isoDate, appointments = []) {
  const hours = dayHours(isoDate)
  let start = hours ? hours.open : DEFAULT_RANGE[0]
  let end = hours ? hours.afterEnd : DEFAULT_RANGE[1]
  for (const item of appointments) {
    start = Math.min(start, toMinutes(item.time))
    end = Math.max(end, toMinutes(item.end_time))
  }
  return { start: Math.floor(start / HOUR) * HOUR, end: Math.ceil(end / HOUR) * HOUR, hours }
}

/**
 * The start times ('HH:MM', every 5 minutes) staff may pick on `date` for a booking of
 * `duration` minutes: from opening as late as it still ends within the closing time, or the
 * end of the after-hours window when `afterHours`. Empty on a closed day.
 */
export function startTimes(date, duration, afterHours) {
  const hours = dayHours(date)
  if (!hours) return []
  const last = (afterHours ? hours.afterEnd : hours.close) - duration
  const times = []
  for (let minute = hours.open; minute <= last; minute += SNAP_MIN) times.push(toTime(minute))
  return times
}

/** Pixels from the top of the grid to `minute`. */
export function minuteToPx(minute, rangeStart) {
  return (minute - rangeStart) * PX_PER_MIN
}

/** The (unsnapped) minute at `px` pixels from the top of the grid. */
export function pxToMinute(px, rangeStart) {
  return px / PX_PER_MIN + rangeStart
}

/** Rounds a minute to the nearest multiple of `step`. */
export function snap(minute, step = SNAP_MIN) {
  return Math.round(minute / step) * step
}

/**
 * Side-by-side lanes for items that overlap in time. `items` have `id`, `start`, `end`
 * (minutes). Returns [{ item, lane, lanes }]: `lanes` is how many lanes the cluster of
 * mutually overlapping items needs, so each block gets width 1/lanes.
 */
export function assignLanes(items) {
  const sorted = [...items].sort((a, b) => a.start - b.start || a.end - b.end)
  const placed = []
  let cluster = []
  let clusterEnd = -Infinity
  let laneEnds = []

  function flush() {
    for (const entry of cluster) entry.lanes = laneEnds.length
    placed.push(...cluster)
    cluster = []
    laneEnds = []
  }

  for (const item of sorted) {
    if (item.start >= clusterEnd) flush()
    let lane = laneEnds.findIndex((end) => end <= item.start)
    if (lane === -1) {
      lane = laneEnds.length
      laneEnds.push(item.end)
    } else {
      laneEnds[lane] = item.end
    }
    cluster.push({ item, lane, lanes: 1 })
    clusterEnd = Math.max(clusterEnd, item.end)
  }
  flush()
  return placed
}

/** Whether a block (see GET /staff/blocks) covers `date`. */
function coversDate(block, date) {
  return block.start_date <= date && date <= block.end_date
}

/**
 * The blocks that matter for one barber's column on `date`:
 * `wholeDay` is a block that closes the barber for the day (whole shop or this barber, no
 * service or category), `hints` are service/category blocks for the column header.
 */
export function blocksFor(date, barberId, blocks) {
  const applying = blocks.filter(
    (block) => coversDate(block, date) && (block.barber_id == null || block.barber_id === barberId),
  )
  return {
    wholeDay: applying.find((b) => b.service_id == null && b.category == null) ?? null,
    hints: applying.filter((b) => b.service_id != null || b.category != null),
  }
}

/**
 * The parts of a barber's column that cannot take a booking, for shading:
 * [{ kind: 'closed' | 'afterHours' | 'break' | 'block', start, end, title?, scope?, reason? }].
 * `range` comes from dayRange(); `breaks` are GET /staff/breaks items.
 */
export function columnZones({ date, barberId, range, breaks = [], blocks = [] }) {
  const zones = []
  const { hours } = range
  if (!hours) {
    zones.push({ kind: 'closed', start: range.start, end: range.end })
  } else {
    if (range.start < hours.open) zones.push({ kind: 'closed', start: range.start, end: hours.open })
    zones.push({ kind: 'afterHours', start: hours.close, end: hours.afterEnd })
    if (range.end > hours.afterEnd) zones.push({ kind: 'closed', start: hours.afterEnd, end: range.end })
  }
  for (const item of breaks) {
    if (item.barber_id !== barberId || item.date !== date) continue
    zones.push({ kind: 'break', start: toMinutes(item.start_time), end: toMinutes(item.end_time), title: item.title })
  }
  const { wholeDay } = blocksFor(date, barberId, blocks)
  if (wholeDay) {
    const scope = wholeDay.barber_id == null ? 'shop' : 'barber'
    zones.push({ kind: 'block', start: range.start, end: range.end, scope, reason: wholeDay.reason ?? null })
  }
  return zones
}
