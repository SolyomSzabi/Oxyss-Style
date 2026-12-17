import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'

import { primaryButton, secondaryButton } from '../../../../components/staff/styles.js'
import { toTime } from '../../../../lib/timeline.js'
import BottomSheet from './BottomSheet.jsx'
import BreakHere from './BreakHere.jsx'

/**
 * What to do with an empty place somebody tapped: add a booking (opens the manual booking
 * page with the barber, day and time filled in) or add a break (a small form right here).
 * `slot` is { barber, minute }; `canAddBreak` is false in a colleague's column.
 */
export default function SlotSheet({ slot, canAddBreak, date, range, breaks, appointments, onBreakAdded, onClose }) {
  const { t } = useTranslation('staff')
  const navigate = useNavigate()
  const here = useLocation()
  const [adding, setAdding] = useState(false)
  const time = toTime(slot.minute)

  function addBooking() {
    const query = new URLSearchParams({ barber: slot.barber.id, date, time })
    // `from` lets the booking page lead back to this very day.
    navigate(`/staff/appointments/new?${query}`, { state: { from: `${here.pathname}${here.search}` } })
  }

  return (
    <BottomSheet label={t('appointments.timeline.slot.sheet', { time, barber: slot.barber.name })} onClose={onClose}>
      <h2 className="mb-3 text-xl">{t('appointments.timeline.slot.sheet', { time, barber: slot.barber.name })}</h2>
      <div className="grid gap-2">
        <button type="button" className={primaryButton} onClick={addBooking}>
          {t('appointments.timeline.slot.addBooking')}
        </button>
        {canAddBreak && !adding && (
          <button type="button" className={secondaryButton} aria-expanded="false" onClick={() => setAdding(true)}>
            {t('appointments.timeline.slot.addBreak')}
          </button>
        )}
      </div>
      {adding && (
        <div className="mt-3">
          <h3 className="mb-2">{t('appointments.timeline.slot.addBreak')}</h3>
          <BreakHere
            barber={slot.barber}
            date={date}
            minute={slot.minute}
            range={range}
            breaks={breaks}
            appointments={appointments}
            onSaved={onBreakAdded}
          />
        </div>
      )}
    </BottomSheet>
  )
}
