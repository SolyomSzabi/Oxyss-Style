import { HEADER_REM } from './layout.js'
import { minuteToPx } from '../../../../lib/timeline.js'

/**
 * The "now" marker across all columns, with the time on the axis. It lives inside the grid
 * (so it scrolls with it); the label sticks to the left edge while the columns scroll. The
 * line runs behind the bookings (z-5), so it never strikes through a name.
 */
export default function NowLine({ minute, time, rangeStart }) {
  const top = `calc(${HEADER_REM}rem + ${minuteToPx(minute, rangeStart)}px)`
  return (
    <>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 z-[4] h-[3px] -translate-y-px bg-oak" style={{ top }} />
      <div
        aria-hidden="true"
        data-testid="now-line"
        className="pointer-events-none absolute inset-x-0 z-[15] flex items-center"
        style={{ top, height: 0 }}
      >
        <span className="sticky left-0 -translate-y-1/2 border border-oak bg-ink px-1 text-center text-[0.7rem] leading-4 font-semibold text-bone" style={{ width: '3rem' }}>
          {time}
        </span>
      </div>
    </>
  )
}
