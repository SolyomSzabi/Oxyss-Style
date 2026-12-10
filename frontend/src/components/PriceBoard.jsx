import { useTranslation } from 'react-i18next'

import { formatPrice, localized } from '../lib/format.js'

/**
 * Services as a price list: name, a hairline, price; the duration below.
 * `withDescriptions` adds each service's description.
 */
export default function PriceBoard({ services, withDescriptions = false }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage

  return (
    <ul>
      {services.map((service) => (
        <li key={service.id} className="py-3">
          <div className="flex items-baseline gap-4">
            <p className="text-lg leading-snug font-medium">{localized(service.name, lang)}</p>
            <span aria-hidden="true" className="min-w-6 flex-1 -translate-y-1 border-b border-paper-line" />
            <p className="text-lg font-semibold whitespace-nowrap tabular-nums">{formatPrice(service.price, lang)}</p>
          </div>
          <p className="max-w-[60ch] text-sm text-muted">
            {t('services.durationMinutes', { minutes: service.duration_minutes })}
          </p>
          {withDescriptions && service.description && (
            <p className="max-w-[60ch] text-sm text-muted">{localized(service.description, lang)}</p>
          )}
        </li>
      ))}
    </ul>
  )
}
