import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { secondaryButton } from '../../../../components/staff/styles.js'
import AppointmentCard from '../AppointmentCard.jsx'

/**
 * The details of one booking as a bottom sheet (a native modal <dialog>: focus trap, Esc and
 * the backdrop come for free). Mount it to open it; `onClose` is called when it closes.
 * `actions` is the action row under the card.
 */
export default function AppointmentSheet({ appointment, actions, onClose }) {
  const { t } = useTranslation('staff')
  const ref = useRef(null)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={t('appointments.timeline.sheet', { time: appointment.time })}
      onClose={onClose}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(event) => event.target === ref.current && ref.current.close()}
      className="m-0 mt-auto max-h-[90dvh] w-full max-w-none overflow-y-auto border-t-2 border-wall bg-marble p-3 text-wall backdrop:bg-wall/60 md:m-auto md:max-w-xl md:border-2"
    >
      <AppointmentCard appointment={appointment} showBarber actions={actions} />
      <div className="mt-3 pb-[env(safe-area-inset-bottom)]">
        <button type="button" className={`${secondaryButton} w-full`} onClick={() => ref.current.close()}>
          {t('appointments.timeline.close')}
        </button>
      </div>
    </dialog>
  )
}
