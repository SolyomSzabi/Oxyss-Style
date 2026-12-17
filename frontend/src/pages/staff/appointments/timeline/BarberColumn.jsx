import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { timing } from '../../../../lib/categories.ts'
import { assignLanes, minuteToPx, pxToMinute, toMinutes, toTime } from '../../../../lib/timeline.js'
import BookingBlock from './BookingBlock.jsx'
import DragGhost from './DragGhost.jsx'
import { gridLines, hatch } from './layout.js'
import { HOLD_SLOP_PX } from './useTimelineDrag.js'

function Zone({ zone, rangeStart }) {
  const { t } = useTranslation('staff')
  const style = {
    top: minuteToPx(zone.start, rangeStart),
    height: minuteToPx(zone.end, zone.start),
  }
  const common = 'pointer-events-none absolute inset-x-0 z-[1] overflow-hidden px-1 text-[0.7rem] leading-tight'

  if (zone.kind === 'closed') return <div aria-hidden="true" className={`${common} bg-ink/15`} style={style} />
  if (zone.kind === 'afterHours') {
    return (
      <div className={`${common} bg-muted/10 text-muted`} style={style}>
        {t('appointments.timeline.afterHours')}
      </div>
    )
  }
  if (zone.kind === 'break') {
    return (
      <div className={`${common} border-y-2 border-alert bg-alert/15 text-alert`} style={{ ...style, ...hatch('rgb(163 38 31 / 0.3)') }}>
        <span className="bg-paper/90 px-0.5 font-semibold">{zone.title}</span>{' '}
        <span className="bg-paper/90 px-0.5">
          {toTime(zone.start)}–{toTime(zone.end)}
        </span>
      </div>
    )
  }
  return (
    <div className={`${common} z-[6] flex items-start justify-center bg-ink/70 pt-4 text-center text-sm font-semibold text-bone`} style={style}>
      <span className="bg-ink px-2 py-1">
        {t(zone.scope === 'shop' ? 'appointments.timeline.blockShop' : 'appointments.timeline.blockBarber')}
        {zone.reason ? `: ${zone.reason}` : ''}
      </span>
    </div>
  )
}

/**
 * One barber's day: grid lines, shaded zones (closed, after hours, breaks, blocks) and the
 * booking blocks. `columnRef` and `data-barber` let the drag code find the column.
 */
export default function BarberColumn({
  barber,
  range,
  zones,
  items,
  now,
  selectedId,
  liftedId,
  dragPropsFor,
  ghost = null,
  highlight = null,
  categoryOf = () => null,
  onSelect,
  onEmptyTap,
}) {
  const height = minuteToPx(range.end, range.start)
  const tapStart = useRef(null)

  // A real tap on an empty place: pointer down and up almost at the same spot. A scroll ends
  // in pointercancel (touch) and a booking handles its own pointer events.
  const tapProps = onEmptyTap
    ? {
        onPointerDown: (event) => {
          const onBooking = event.target.closest?.('button')
          const secondary = event.pointerType === 'mouse' && event.button !== 0
          tapStart.current = onBooking || secondary ? null : { id: event.pointerId, x: event.clientX, y: event.clientY }
        },
        onPointerCancel: () => {
          tapStart.current = null
        },
        onPointerUp: (event) => {
          const start = tapStart.current
          tapStart.current = null
          if (!start || start.id !== event.pointerId) return
          if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > HOLD_SLOP_PX) return
          const top = event.currentTarget.getBoundingClientRect().top
          onEmptyTap(barber, pxToMinute(event.clientY - top, range.start))
        },
      }
    : {}
  const placed = assignLanes(items.map((a) => ({ id: a.id, start: toMinutes(a.time), end: toMinutes(a.end_time), a })))

  return (
    <div
      role="group"
      aria-label={barber.name}
      data-barber={barber.id}
      data-column=""
      className={`relative border-l border-paper-line ${highlight === 'ok' ? 'bg-leaf/10' : ''}`}
      style={{ height, ...gridLines }}
      {...tapProps}
    >
      {zones.map((zone, index) => (
        <Zone key={`${zone.kind}-${index}`} zone={zone} rangeStart={range.start} />
      ))}
      {placed.map(({ item, lane, lanes }) => (
        <BookingBlock
          key={item.id}
          appointment={item.a}
          rangeStart={range.start}
          lane={lane}
          lanes={lanes}
          category={categoryOf(item.a)}
          when={timing(item.a, now)}
          selected={selectedId === item.id}
          lifted={liftedId === item.id}
          dragProps={dragPropsFor?.(item.a)}
          onSelect={onSelect}
        />
      ))}
      {ghost && ghost.target.barberId === barber.id && (
        <DragGhost ghost={ghost} barberName={barber.name} rangeStart={range.start} />
      )}
    </div>
  )
}
