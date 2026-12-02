import { useTranslation } from 'react-i18next'

import { isPast } from '../../../../lib/moveRules.js'
import { assignLanes, minuteToPx, toMinutes, toTime } from '../../../../lib/timeline.js'
import BookingBlock from './BookingBlock.jsx'
import DragGhost from './DragGhost.jsx'
import { gridLines, hatch } from './layout.js'

function Zone({ zone, rangeStart }) {
  const { t } = useTranslation('staff')
  const style = {
    top: minuteToPx(zone.start, rangeStart),
    height: minuteToPx(zone.end, zone.start),
  }
  const common = 'pointer-events-none absolute inset-x-0 z-[1] overflow-hidden px-1 text-[0.7rem] leading-tight'

  if (zone.kind === 'closed') return <div aria-hidden="true" className={`${common} bg-wall/15`} style={style} />
  if (zone.kind === 'afterHours') {
    return (
      <div className={`${common} bg-vein/10 text-vein`} style={style}>
        {t('appointments.timeline.afterHours')}
      </div>
    )
  }
  if (zone.kind === 'break') {
    return (
      <div className={`${common} border-y border-wall/30 text-wall/80`} style={{ ...style, ...hatch('rgb(36 38 43 / 0.2)') }}>
        <span className="bg-marble/90 px-0.5 font-semibold">{zone.title}</span>{' '}
        <span className="bg-marble/90 px-0.5">
          {toTime(zone.start)}–{toTime(zone.end)}
        </span>
      </div>
    )
  }
  return (
    <div className={`${common} z-[6] flex items-start justify-center bg-wall/70 pt-4 text-center text-sm font-semibold text-bone`} style={style}>
      <span className="bg-wall px-2 py-1">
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
  onSelect,
}) {
  const height = minuteToPx(range.end, range.start)
  const placed = assignLanes(items.map((a) => ({ id: a.id, start: toMinutes(a.time), end: toMinutes(a.end_time), a })))

  return (
    <div
      role="group"
      aria-label={barber.name}
      data-barber={barber.id}
      data-column=""
      className={`relative border-l border-greige ${highlight === 'ok' ? 'bg-emerald-50' : ''}`}
      style={{ height, ...gridLines }}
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
          past={isPast(item.a, now)}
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
