import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import Notice from '../../../../components/staff/Notice.jsx'
import { inputClass, primaryButton, secondaryButton } from '../../../../components/staff/styles.js'
import { addDays, shopNowTime, shopToday } from '../../../../lib/dates.ts'
import { postMove } from '../../../../lib/moveRequest.ts'
import { canDrag, offersAll } from '../../../../lib/moveRules.js'
import { useAuth } from '../../../../lib/staffAuth.tsx'
import { moveErrorKey } from '../../../../lib/staffErrors.js'
import { startTimes } from '../../../../lib/timeline.js'

// The server accepts dates up to this far from today (see MAX_BOOKING_DATE_DISTANCE).
const MAX_DAYS = 366

/**
 * The keyboard-friendly way to move a booking, and the only way to move it to another day:
 * date, time and (admins only) barber, then the same Save request as drag and drop.
 * `barbers` are the active barbers, `offers` { [barberId]: Set of service ids } (admins),
 * `afterHours` whether the booking's service has an after-hours price.
 * `onMoved(updated)` gets the server's answer; `onStale()` asks the day to reload.
 */
export default function MoveForm({ appointment, barbers, offers, afterHours, onMoved, onStale }) {
  const { t } = useTranslation('staff')
  const { account, request } = useAuth()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [date, setDate] = useState(appointment.date)
  const [time, setTime] = useState(appointment.time)
  const [barberId, setBarberId] = useState(appointment.barber_id)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const dateRef = useRef(null)

  // The button that opened the form is gone: keep the keyboard where the action is.
  useEffect(() => {
    if (open) dateRef.current?.focus()
  }, [open])

  const today = shopToday()
  if (!canDrag(appointment, account, { date: today, time: shopNowTime() })) return null

  const options = startTimes(date, appointment.duration_minutes, afterHours)
  // Only admins may pick a barber, and only one who offers every service (or the current one).
  const choices = account?.is_admin
    ? (barbers ?? []).filter((b) => b.id === appointment.barber_id || offersAll(offers, b.id, appointment))
    : []
  const unchanged = date === appointment.date && time === appointment.time && barberId === appointment.barber_id
  const closed = options.length === 0

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setFailure(null)
    try {
      onMoved(await postMove(request, appointment, { barberId, date, time }))
    } catch (error) {
      setFailure(moveErrorKey(error))
      if ([403, 404, 409].includes(error.status)) onStale()
    } finally {
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <div className="mt-3">
        <button type="button" aria-expanded="false" aria-controls={id} className={secondaryButton} onClick={() => setOpen(true)}>
          {t('appointments.move.form.open')}
        </button>
      </div>
    )
  }

  return (
    <form id={id} onSubmit={submit} className="mt-3 space-y-3 border-t border-paper-line pt-3">
      <h3 className="font-semibold">{t('appointments.move.form.open')}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium">{t('appointments.move.form.date')}</span>
          <input
            ref={dateRef}
            type="date"
            value={date}
            min={today}
            max={addDays(today, MAX_DAYS)}
            required
            onChange={(event) => {
              setDate(event.target.value)
              setTime('')
            }}
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium">{t('appointments.move.form.time')}</span>
          <select value={time} required disabled={closed} onChange={(event) => setTime(event.target.value)} className={inputClass}>
            <option value="">{t('appointments.move.form.timePick')}</option>
            {options.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        {choices.length > 1 && (
          <label className="block sm:col-span-2">
            <span className="text-sm font-medium">{t('appointments.move.form.barber')}</span>
            <select value={barberId} onChange={(event) => setBarberId(event.target.value)} className={inputClass}>
              {choices.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {closed && date && <Notice>{t('appointments.move.form.closedDay')}</Notice>}
      <Notice tone="error">{failure && t(failure)}</Notice>
      <div className="flex gap-2">
        <button type="submit" disabled={busy || unchanged || closed || !time} className={primaryButton}>
          {busy ? t('common.saving') : t('appointments.move.form.submit')}
        </button>
        <button type="button" disabled={busy} className={secondaryButton} onClick={() => setOpen(false)}>
          {t('appointments.move.cancel')}
        </button>
      </div>
    </form>
  )
}
