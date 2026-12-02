import { useTranslation } from 'react-i18next'

import AppointmentCard from '../AppointmentCard.jsx'
import BottomSheet from './BottomSheet.jsx'

/**
 * The details of one booking as a bottom sheet. Mount it to open it; `onClose` is called
 * when it closes. `actions` is the action row under the card.
 */
export default function AppointmentSheet({ appointment, actions, onClose }) {
  const { t } = useTranslation('staff')
  return (
    <BottomSheet label={t('appointments.timeline.sheet', { time: appointment.time })} onClose={onClose}>
      <AppointmentCard appointment={appointment} showBarber actions={actions} />
    </BottomSheet>
  )
}
