import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { Answer, Slot } from '../../api/types.ts'
import { serviceQuery } from '../../lib/bundle.ts'
import { formatPrice, localeFor } from '../../lib/format.ts'
import { useApi } from '../../lib/useApi.ts'
import {
  BOOKING_HORIZON_DAYS,
  addDays,
  addMonths,
  formatDay,
  monthGrid,
  monthOf,
  shopToday,
  weekdayNames,
} from '../../lib/dates.ts'

interface TimeStepProps {
  barberId: string
  serviceIds: string[]
  date: string | null
  time: string | null
  onSelectDate: (date: string) => void
  onSelectTime: (time: string, price: number) => void
  /** Changes when availability must be fetched again. */
  reloadKey: number
}

export default function TimeStep({
  barberId,
  serviceIds,
  date,
  time,
  onSelectDate,
  onSelectTime,
  reloadKey,
}: TimeStepProps) {
  const { t, i18n } = useTranslation()
  const locale = localeFor(i18n.resolvedLanguage)
  const today = shopToday()
  const lastDay = addDays(today, BOOKING_HORIZON_DAYS)
  const [month, setMonth] = useState(monthOf(date || today))
  const slotsRef = useRef<HTMLElement>(null)

  // On a phone the times are under the calendar, out of sight: bring them up after a tap.
  function pickDate(day: string) {
    onSelectDate(day)
    requestAnimationFrame(() => {
      const section = slotsRef.current
      if (section && section.getBoundingClientRect().top > window.innerHeight * 0.6) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    })
  }

  const base = `/barbers/${encodeURIComponent(barberId)}`
  const service = serviceQuery(serviceIds)
  const available = useApi<Answer<'/barbers/{barber_id}/available-dates'>>(
    `${base}/available-dates?${service}&month=${month}&r=${reloadKey}`,
  )
  const slots = useApi<Answer<'/barbers/{barber_id}/slots'>>(
    date ? `${base}/slots?${service}&date=${date}&r=${reloadKey}` : null,
  )
  const openDays = new Set(available.data?.dates ?? [])

  const canGoBack = month > monthOf(today)
  const canGoForward = month < monthOf(lastDay)

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section aria-labelledby="calendar-title">
        <div className="flex items-center justify-between">
          <h3 id="calendar-title" className="text-xl font-semibold capitalize" aria-live="polite">
            {formatDay(`${month}-01`, locale, { month: 'long', year: 'numeric' })}
          </h3>
          <div className="flex gap-1">
            <MonthButton disabled={!canGoBack} onClick={() => setMonth(addMonths(month, -1))} label={t('booking.time.prevMonth')} dir="prev" />
            <MonthButton disabled={!canGoForward} onClick={() => setMonth(addMonths(month, 1))} label={t('booking.time.nextMonth')} dir="next" />
          </div>
        </div>

        <table className="mt-4 w-full table-fixed border-collapse text-center" aria-busy={available.loading}>
          <thead>
            <tr>
              {weekdayNames(locale).map((name) => (
                <th key={name} scope="col" className="pb-2 label text-xs text-muted">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {monthGrid(month).map((week, i) => (
              <tr key={i}>
                {week.map((day, j) => (
                  <td key={j} className="p-0.5">
                    {day && (
                      <DayButton
                        day={day}
                        open={openDays.has(day)}
                        selected={day === date}
                        isToday={day === today}
                        label={formatDay(day, locale)}
                        onClick={() => pickDate(day)}
                      />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {available.error !== null && <p role="alert" className="mt-3">{t('booking.loadErrorShort')}</p>}
        {available.data && !available.data.dates.length && (
          <p className="mt-3 text-muted">{t('booking.time.noDaysThisMonth')}</p>
        )}
      </section>

      <section ref={slotsRef} aria-labelledby="slots-title" className="scroll-mt-24">
        <h3 id="slots-title" className="text-xl font-semibold">
          {date ? formatDay(date, locale) : t('booking.time.pickDayFirst')}
        </h3>
        {date && (
          <div className="mt-4" aria-live="polite" aria-busy={slots.loading}>
            {slots.loading && <p className="text-muted">{t('common.loading')}</p>}
            {slots.error !== null && <p role="alert">{t('booking.loadErrorShort')}</p>}
            {slots.data && <SlotGrid slots={slots.data.slots} time={time} onSelect={onSelectTime} />}
          </div>
        )}
      </section>
    </div>
  )
}

interface DayButtonProps {
  day: string
  open: boolean
  selected: boolean
  isToday: boolean
  label: string
  onClick: () => void
}

function DayButton({ day, open, selected, isToday, label, onClick }: DayButtonProps) {
  const number = Number(day.slice(8))
  if (!open) {
    return (
      <span aria-hidden="true" className="flex aspect-square items-center justify-center text-sm text-muted/45">
        {number}
      </span>
    )
  }
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label}
      onClick={onClick}
      className={`flex aspect-square w-full items-center justify-center rounded-md text-base font-semibold tabular-nums transition-colors ${
        selected ? 'bg-ink text-bone' : 'border border-ink/20 bg-bone hover:bg-paper-2'
      } ${isToday && !selected ? 'ring-2 ring-oak ring-inset' : ''}`}
    >
      {number}
    </button>
  )
}

interface MonthButtonProps {
  disabled: boolean
  onClick: () => void
  label: string
  dir: 'prev' | 'next'
}

function MonthButton({ disabled, onClick, label, dir }: MonthButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="flex h-11 w-11 items-center justify-center text-xl disabled:opacity-30"
    >
      <span aria-hidden="true">{dir === 'prev' ? '‹' : '›'}</span>
    </button>
  )
}

interface SlotGridProps {
  slots: Slot[]
  time: string | null
  onSelect: TimeStepProps['onSelectTime']
}

function SlotGrid({ slots, time, onSelect }: SlotGridProps) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const free = slots.filter((slot) => slot.available)

  if (!free.length) return <p>{t('booking.time.dayFull')}</p>

  return (
    <ul className="grid grid-cols-4 gap-2">
      {free.map((slot) => {
        const selected = slot.time === time
        return (
          <li key={slot.time} className={slot.after_hours ? 'col-span-full' : ''}>
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(slot.time, slot.price)}
              className={`w-full min-h-12 rounded-md px-2 font-semibold tabular-nums transition-colors ${
                selected
                  ? 'border border-ink bg-ink text-bone'
                  : 'border border-ink/30 bg-bone hover:border-ink'
              }`}
            >
              {slot.time}
              {slot.after_hours && (
                <span className="ml-2 text-sm font-normal">
                  {t('booking.time.afterHours', { price: formatPrice(slot.price, lang) })}
                </span>
              )}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
