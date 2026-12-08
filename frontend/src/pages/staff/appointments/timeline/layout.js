import { GRID_MIN, PX_PER_MIN } from '../../../../lib/timeline.js'

// Sizes shared by the grid, the axis and the now line.
export const HEADER_REM = 3
export const AXIS_REM = 3
export const MIN_COLUMN_REM = 7

/** Hour lines solid, quarter-hour lines faint; the grid starts on a whole hour. */
export const gridLines = {
  backgroundImage: [
    'linear-gradient(to bottom, var(--color-paper-line) 1px, transparent 1px)',
    'linear-gradient(to bottom, rgb(207 200 188 / 0.4) 1px, transparent 1px)',
  ].join(', '),
  backgroundSize: `100% ${60 * PX_PER_MIN}px, 100% ${GRID_MIN * PX_PER_MIN}px`,
}

/** A diagonal hatch over `color`, for breaks and past bookings. */
export function hatch(stripe = 'rgb(31 27 23 / 0.16)') {
  return { backgroundImage: `repeating-linear-gradient(135deg, transparent 0 6px, ${stripe} 6px 8px)` }
}
