import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import ConfirmButton from '../../../../components/staff/ConfirmButton.jsx'
import Notice from '../../../../components/staff/Notice.jsx'
import { inputClass, primaryButton, secondaryButton } from '../../../../components/staff/styles.js'
import { formatDay } from '../../../../lib/dates.js'
import { localeFor } from '../../../../lib/format.js'
import { useAuth } from '../../../../lib/staffAuth.jsx'
import { errorKey } from '../../../../lib/staffErrors.js'
import { blocksFor } from '../../../../lib/timeline.js'
import BottomSheet from './BottomSheet.jsx'

const OPEN = ['pending', 'confirmed']

/**
 * A day off for one barber, from the column header: add it (a block of just this day), or
 * remove it again. Only a block for exactly this barber and this single day is removed here;
 * longer absences and shop closures are managed on the Schedule page. Bookings of that day
 * are listed and are NOT cancelled automatically (the blocked day only stops new bookings).
 * `onDone(messageKey)` is called after a change; `blocks` and `appointments` are what is loaded.
 */
export default function DayOffSheet({ barber, date, blocks, appointments, onDone, onClose }) {
  const { t, i18n } = useTranslation('staff')
  const { request } = useAuth()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const label = formatDay(date, localeFor(i18n.resolvedLanguage))

  const exact = blocks.find(
    (b) => b.barber_id === barber.id && b.service_id == null && b.category == null && b.start_date === date && b.end_date === date,
  )
  const longer = !exact && blocksFor(date, barber.id, blocks).wholeDay
  const booked = appointments.filter((a) => a.barber_id === barber.id && a.date === date && OPEN.includes(a.status))

  async function run(send, doneKey) {
    setBusy(true)
    setFailure(null)
    try {
      await send()
      onDone(doneKey)
    } catch (error) {
      setFailure(errorKey(error))
      setBusy(false)
    }
  }

  const add = () =>
    run(
      () =>
        request('/staff/blocks', {
          method: 'POST',
          body: { start_date: date, end_date: date, barber_id: barber.id, ...(reason.trim() && { reason: reason.trim() }) },
        }),
      'appointments.timeline.dayOff.added',
    )
  const remove = () => run(() => request(`/staff/blocks/${encodeURIComponent(exact.id)}`, { method: 'DELETE' }), 'appointments.timeline.dayOff.removed')

  return (
    <BottomSheet label={t('appointments.timeline.dayOff.sheet', { date: label, barber: barber.name })} onClose={onClose}>
      <h2 className="mb-1 text-xl font-bold first-letter:uppercase">{barber.name}</h2>
      <p className="mb-3 text-wall/80">{label}</p>

      {exact && (
        <div className="space-y-3">
          <Notice>{t('appointments.timeline.dayOff.isOff')}</Notice>
          <button type="button" disabled={busy} className={`${secondaryButton} w-full`} onClick={remove}>
            {t('appointments.timeline.dayOff.remove')}
          </button>
        </div>
      )}

      {longer && (
        <div className="space-y-3">
          <Notice>{t('appointments.timeline.dayOff.longer')}</Notice>
          <Link to="/staff/schedule" className={`${secondaryButton} w-full`}>
            {t('appointments.timeline.dayOff.schedule')}
          </Link>
        </div>
      )}

      {!exact && !longer && (
        <div className="space-y-3">
          <label className="block">
            <span className="text-sm font-medium">{t('appointments.timeline.dayOff.reason')}</span>
            <input type="text" value={reason} maxLength={200} onChange={(event) => setReason(event.target.value)} className={inputClass} />
          </label>
          {booked.length > 0 && (
            <Notice tone="error">
              {t('appointments.timeline.dayOff.bookings', { count: booked.length, times: booked.map((a) => a.time).join(', ') })}
            </Notice>
          )}
          {booked.length > 0 ? (
            <ConfirmButton disabled={busy} className={`${primaryButton} w-full`} onConfirm={add}>
              {t('appointments.timeline.dayOff.add', { date: label })}
            </ConfirmButton>
          ) : (
            <button type="button" disabled={busy} className={`${primaryButton} w-full`} onClick={add}>
              {t('appointments.timeline.dayOff.add', { date: label })}
            </button>
          )}
        </div>
      )}
      <Notice tone="error" className="mt-3">
        {failure && t(failure)}
      </Notice>
    </BottomSheet>
  )
}
