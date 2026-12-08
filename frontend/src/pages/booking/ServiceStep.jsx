import { useTranslation } from 'react-i18next'

import { formatPrice, localized } from '../../lib/format.js'
import ChoiceButton from './ChoiceButton.jsx'
import StepStatus from './StepStatus.jsx'

const CATEGORIES = ['men', 'women', 'children']

/** The chosen barber's own services, with that barber's price and duration. */
export default function ServiceStep({ services, selectedId, onSelect }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage

  return (
    <StepStatus query={services} emptyText={t('booking.service.none')}>
      {(list) => (
        <div className="space-y-8">
          {CATEGORIES.map((category) => {
            const items = list.filter((s) => s.category === category)
            if (!items.length) return null
            return (
              <section key={category} aria-labelledby={`svc-${category}`}>
                <h3 id={`svc-${category}`} className="text-lg font-semibold text-muted">
                  {t(`services.page.categories.${category}`)}
                </h3>
                <ul className="mt-3 grid gap-3">
                  {items.map((service) => (
                    <li key={service.id}>
                      <ChoiceButton selected={service.id === selectedId} onClick={() => onSelect(service.id)}>
                        <span className="flex items-baseline justify-between gap-4">
                          <span className="font-display text-xl font-semibold">{localized(service.name, lang)}</span>
                          <span className="font-display text-xl font-semibold whitespace-nowrap tabular-nums">
                            {formatPrice(service.price, lang)}
                          </span>
                        </span>
                        <span className={`mt-1 block text-sm ${service.id === selectedId ? 'text-bone-dim' : 'text-muted'}`}>
                          {service.description ? `${localized(service.description, lang)}. ` : ''}
                          {t('services.durationMinutes', { minutes: service.duration_minutes })}
                        </span>
                      </ChoiceButton>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      )}
    </StepStatus>
  )
}
