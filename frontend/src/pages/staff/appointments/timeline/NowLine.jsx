import { HEADER_REM } from './layout.js'
import { minuteToPx } from '../../../../lib/timeline.js'

/**
 * The "now" marker across all columns, with the time on the axis. It lives inside the grid
 * (so it scrolls with it); the label sticks to the left edge while the columns scroll.
 */
export default function NowLine({ minute, time, rangeStart }) {
  return (
    <div
      aria-hidden="true"
      data-testid="now-line"
      className="pointer-events-none absolute inset-x-0 z-[15] flex items-center"
      style={{ top: `calc(${HEADER_REM}rem + ${minuteToPx(minute, rangeStart)}px)`, height: 0 }}
    >
      <span className="sticky left-0 -translate-y-1/2 border border-mustard bg-ink px-1 text-center text-[0.7rem] leading-4 font-semibold text-bone" style={{ width: '3rem' }}>
        {time}
      </span>
      {/* Mustard with an ink outline: visible on the light grid and across dark booking blocks. */}
      <span className="h-[3px] flex-1 -translate-y-px bg-mustard shadow-[0_0_0_1px_var(--color-ink)]" />
    </div>
  )
}
