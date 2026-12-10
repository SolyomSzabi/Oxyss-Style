import { useTranslation } from 'react-i18next'

import { portrait } from '../../lib/photos.js'
import ChoiceButton from './ChoiceButton.jsx'
import StepStatus from './StepStatus.jsx'

export default function BarberStep({ barbers, selectedId, onSelect }) {
  const { t } = useTranslation()

  return (
    <StepStatus query={barbers} emptyText={t('booking.barber.none')}>
      {(list) => (
        <ul className="grid gap-3 sm:grid-cols-2">
          {list.map((barber) => (
            <li key={barber.id} className="grid">
              <ChoiceButton selected={barber.id === selectedId} onClick={() => onSelect(barber.id)}>
                <span className="flex items-center gap-4">
                  {barber.image_url ? (
                    <img {...portrait(barber.image_url)} sizes="4rem" alt="" className="h-16 w-16 shrink-0 rounded object-cover" />
                  ) : (
                    <span aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center bg-ink rounded text-2xl font-semibold text-bone">
                      {barber.name.charAt(0)}
                    </span>
                  )}
                  <span>
                    <span className="block text-xl font-semibold">{barber.name}</span>
                    <span className="block text-sm leading-snug opacity-80">
                      {t(`barberBios.${barber.id}`, { defaultValue: '' })}
                    </span>
                  </span>
                </span>
              </ChoiceButton>
            </li>
          ))}
        </ul>
      )}
    </StepStatus>
  )
}
