import { useTranslation } from 'react-i18next'

import { formatPrice, localized } from '../lib/format.js'

/**
 * Services as a barbershop price board: name, dotted leader, price; duration below.
 * `withDescriptions` adds each service's description line.
 */
export default function PriceBoard({ services, withDescriptions = false }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage

  return (
    <ul className="divide-y divide-marble-shade">
      {services.map((service) => (
        <li key={service.id} className="py-4">
          <div className="flex items-baseline gap-3">
            <h3 className="font-display text-xl font-semibold md:text-2xl">
              {localized(service.name, lang)}
            </h3>
            <span aria-hidden="true" className="min-w-6 flex-1 translate-y-[-0.3em] border-b-2 border-dotted border-vein/50" />
            <p className="font-display text-xl font-semibold whitespace-nowrap tabular-nums md:text-2xl">
              {formatPrice(service.price, lang)}
            </p>
          </div>
          <p className="mt-1 text-sm text-vein">
            {withDescriptions && service.description ? `${localized(service.description, lang)}. ` : ''}
            {t('services.durationMinutes', { minutes: service.duration_minutes })}
          </p>
        </li>
      ))}
    </ul>
  )
}
