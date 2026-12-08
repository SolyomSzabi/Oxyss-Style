import { minuteToPx, toTime } from '../../../../lib/timeline.js'

/** Hour labels down the left edge; it sticks while the columns scroll sideways. */
export default function TimeAxis({ range }) {
  const hours = []
  for (let minute = range.start; minute < range.end; minute += 60) hours.push(minute)
  const height = minuteToPx(range.end, range.start)

  return (
    <div
      aria-hidden="true"
      className="sticky left-0 z-10 border-r border-paper-line bg-paper text-[0.7rem] text-ink/70"
      style={{ height }}
    >
      {hours.map((minute) => (
        <span
          key={minute}
          className="absolute right-1 leading-none"
          style={{ top: minuteToPx(minute, range.start) + 3 }}
        >
          {toTime(minute)}
        </span>
      ))}
    </div>
  )
}
