import { useTranslation } from 'react-i18next'

import ChoiceButton from './ChoiceButton.jsx'
import StepStatus from './StepStatus.jsx'

export default function BarberStep({ barbers, selectedId, onSelect }) {
  const { t } = useTranslation()

  return (
    <StepStatus query={barbers} emptyText={t('booking.barber.none')}>
      {(list) => (
        <ul className="grid gap-3 sm:grid-cols-2">
          {list.map((barber) => (
            <li key={barber.id}>
              <ChoiceButton selected={barber.id === selectedId} onClick={() => onSelect(barber.id)}>
                <span className="flex items-center gap-4">
                  {barber.image_url ? (
                    <img src={barber.image_url} alt="" className="h-14 w-14 shrink-0 object-cover" />
                  ) : (
                    <span aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center bg-wall-deep font-display text-2xl font-bold text-bone">
                      {barber.name.charAt(0)}
                    </span>
                  )}
                  <span className="font-display text-xl font-semibold">{barber.name}</span>
                </span>
              </ChoiceButton>
            </li>
          ))}
        </ul>
      )}
    </StepStatus>
  )
}
