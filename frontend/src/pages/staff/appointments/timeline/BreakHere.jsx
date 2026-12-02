import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import Notice from '../../../../components/staff/Notice.jsx'
import { inputClass, primaryButton } from '../../../../components/staff/styles.js'
import { useAuth } from '../../../../lib/staffAuth.jsx'
import { errorKey } from '../../../../lib/staffErrors.js'
import { dayHours, SNAP_MIN, toMinutes, toTime } from '../../../../lib/timeline.js'

const QUICK = [
  { key: 'm15', minutes: 15 },
  { key: 'm30', minutes: 30 },
  { key: 'h1', minutes: 60 },
]
const OPEN = ['pending', 'confirmed']

const overlaps = (aStart, aEnd, bStart, bEnd) => aStart < bEnd && aEnd > bStart

function minutesList(from, to) {
  const list = []
  for (let minute = from; minute <= to; minute += SNAP_MIN) list.push(minute)
  return list
}

/**
 * The inline "add a break here" form of the empty-place sheet. Starts at the tapped time;
 * a break may not overlap another break, but may cover bookings (they stay; a warning says
 * how many). `range` is the day's grid span, `breaks` and `appointments` what is loaded.
 */
export default function BreakHere({ barber, date, minute, range, breaks, appointments, onSaved }) {
  const { t } = useTranslation('staff')
  const { request } = useAuth()
  const [start, setStart] = useState(minute)
  const [end, setEnd] = useState(Math.min(minute + 30, range.end))
  const [title, setTitle] = useState(t('schedule.breaks.defaultName'))
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)

  // "Until the end of the day": closing time, or the end of the after-hours window if the
  // break starts in it.
  const hours = dayHours(date)
  const dayEnd = hours ? (start >= hours.close ? hours.afterEnd : hours.close) : range.end

  const startOptions = minutesList(range.start, range.end - SNAP_MIN)
  const endOptions = minutesList(start + SNAP_MIN, range.end)
  const mine = (item) => item.barber_id === barber.id && item.date === date
  const clash = breaks.some((b) => mine(b) && overlaps(start, end, toMinutes(b.start_time), toMinutes(b.end_time)))
  const covered = appointments.filter(
    (a) => mine(a) && OPEN.includes(a.status) && overlaps(start, end, toMinutes(a.time), toMinutes(a.end_time)),
  ).length
  const invalid = end <= start || clash

  function changeStart(value) {
    const next = Number(value)
    setStart(next)
    if (end <= next) setEnd(Math.min(next + 30, range.end)) // keep a valid end
  }

  async function submit(event) {
    event.preventDefault()
    if (busy || invalid) return
    setBusy(true)
    setFailure(null)
    try {
      await request('/staff/breaks', {
        method: 'POST',
        body: {
          barber_id: barber.id,
          date,
          start_time: toTime(start),
          end_time: toTime(end),
          title: title.trim() || t('schedule.breaks.defaultName'),
        },
      })
      onSaved()
    } catch (error) {
      setFailure(errorKey(error))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 border-t border-greige pt-3">
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-sm font-medium">{t('appointments.timeline.slot.start')}</span>
          <select value={start} onChange={(event) => changeStart(event.target.value)} className={inputClass}>
            {startOptions.map((value) => (
              <option key={value} value={value}>
                {toTime(value)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium">{t('appointments.timeline.slot.end')}</span>
          <select value={end} onChange={(event) => setEnd(Number(event.target.value))} className={inputClass}>
            {endOptions.map((value) => (
              <option key={value} value={value}>
                {toTime(value)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div role="group" aria-label={t('appointments.timeline.slot.duration')} className="flex flex-wrap gap-2">
        {QUICK.map(({ key, minutes }) => (
          <button
            key={key}
            type="button"
            className="min-h-11 border border-wall/40 bg-white px-3 font-medium hover:border-wall"
            onClick={() => setEnd(Math.min(start + minutes, range.end))}
          >
            {t(`appointments.timeline.slot.${key}`)}
          </button>
        ))}
        <button
          type="button"
          disabled={dayEnd <= start}
          className="min-h-11 border border-wall/40 bg-white px-3 font-medium hover:border-wall disabled:opacity-40"
          onClick={() => setEnd(dayEnd)}
        >
          {t('appointments.timeline.slot.untilEnd')}
        </button>
      </div>

      <label className="block">
        <span className="text-sm font-medium">{t('appointments.timeline.slot.title')}</span>
        <input type="text" value={title} maxLength={80} onChange={(event) => setTitle(event.target.value)} className={inputClass} />
      </label>

      {clash && <Notice tone="error">{t('appointments.timeline.slot.clash')}</Notice>}
      {!clash && covered > 0 && <Notice>{t('appointments.timeline.slot.covered', { count: covered })}</Notice>}
      <Notice tone="error">{failure && t(failure)}</Notice>
      <button type="submit" disabled={busy || invalid} className={`${primaryButton} w-full`}>
        {busy ? t('common.saving') : t('appointments.timeline.slot.saveBreak')}
      </button>
    </form>
  )
}
