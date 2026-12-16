import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { minuteToPx, toMinutes, toTime } from '../../../../lib/timeline.js'
import BarberColumn from './BarberColumn.jsx'
import { AXIS_REM, HEADER_REM, MIN_COLUMN_REM } from './layout.js'
import NowLine from './NowLine.jsx'
import TimeAxis from './TimeAxis.jsx'

/**
 * The scrolling day grid: a sticky barber row on top, a sticky time axis on the left and one
 * column per barber. `columns` is [{ barber, zones, items, hints }]. `nowMinute` is the
 * current minute of the day, or null when the shown day is not today.
 */
export default function TimelineGrid({
  date,
  range,
  columns,
  now,
  nowMinute,
  selectedId,
  liftedId,
  dragPropsFor,
  ghost = null,
  highlights = {},
  categoryOf,
  scrollRef: externalRef,
  onSelect,
  onEmptyTap,
  canTapHeader,
  onHeaderTap,
}) {
  const { t } = useTranslation('staff')
  const ownRef = useRef(null)
  const scrollRef = externalRef ?? ownRef
  const count = columns.length
  const firstBooking = Math.min(
    ...columns.flatMap((column) => column.items.map((item) => toMinutes(item.time))),
  )

  // Where to start: a bit before "now" today, otherwise at the first booking or opening.
  useLayoutEffect(() => {
    const element = scrollRef.current
    if (!element) return undefined
    let target = range.hours?.open ?? range.start
    if (nowMinute != null) target = nowMinute - 30
    else if (Number.isFinite(firstBooking)) target = Math.min(target, firstBooking - 15)
    const top = Math.max(0, minuteToPx(target, range.start))
    // The flex layout may give the container its final height only after this first paint;
    // until it can scroll, scrollTop would stay 0. Apply it once it can.
    const apply = () => {
      if (element.scrollHeight <= element.clientHeight) return false
      element.scrollTop = top
      return true
    }
    if (apply() || typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(() => apply() && observer.disconnect())
    observer.observe(element)
    if (element.firstElementChild) observer.observe(element.firstElementChild)
    return () => observer.disconnect()
    // Only once per shown day: the grid is keyed by date, polling must not move the view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div
      ref={scrollRef}
      role="region"
      aria-label={t('appointments.timeline.label')}
      data-date={date}
      className="relative min-h-48 flex-1 overflow-auto overscroll-contain border border-paper-line bg-bone"
    >
      <div
        className="relative grid"
        style={{
          gridTemplateColumns: `${AXIS_REM}rem repeat(${count}, minmax(${MIN_COLUMN_REM}rem, 1fr))`,
          minWidth: `calc(${AXIS_REM}rem + ${count * MIN_COLUMN_REM}rem)`,
        }}
      >
        <div className="sticky top-0 left-0 z-30 border-r border-b border-ink-line bg-ink" style={{ height: `${HEADER_REM}rem` }} />
        {columns.map(({ barber, hints }) => {
          const content = (
            <>
              <span className="truncate text-sm font-bold">{barber.name}</span>
              {barber.inactive && <span className="truncate text-[0.7rem] text-bone-dim">{t('appointments.timeline.inactive')}</span>}
              {hints.length > 0 && (
                <span className="truncate text-[0.7rem] text-bone-dim">
                  {t('appointments.timeline.hint', { what: hints.map((hint) => hint.label).join(', ') })}
                </span>
              )}
            </>
          )
          const inner = 'flex size-full min-w-0 flex-col justify-center px-2 text-left'
          return (
            <div
              key={barber.id}
              className="sticky top-0 z-20 overflow-hidden border-b border-l border-ink-line bg-ink text-bone"
              style={{ height: `${HEADER_REM}rem` }}
              title={hints.map((hint) => hint.label).join(', ') || undefined}
            >
              {canTapHeader?.(barber) ? (
                <button
                  type="button"
                  aria-label={t('appointments.timeline.dayOff.open', { barber: barber.name })}
                  className={`${inner} hover:bg-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-alert`}
                  onClick={() => onHeaderTap(barber)}
                >
                  {content}
                </button>
              ) : (
                <div className={inner}>{content}</div>
              )}
            </div>
          )
        })}

        <TimeAxis range={range} />
        {columns.map(({ barber, zones, items }) => (
          <BarberColumn
            key={barber.id}
            barber={barber}
            range={range}
            zones={zones}
            items={items}
            now={now}
            selectedId={selectedId}
            liftedId={liftedId}
            dragPropsFor={dragPropsFor}
            ghost={ghost}
            highlight={highlights[barber.id] ?? null}
            categoryOf={categoryOf}
            onSelect={onSelect}
            onEmptyTap={onEmptyTap}
          />
        ))}

        {nowMinute != null && nowMinute >= range.start && nowMinute <= range.end && (
          <NowLine minute={nowMinute} time={toTime(nowMinute)} rangeStart={range.start} />
        )}
      </div>
    </div>
  )
}
