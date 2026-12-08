import { useTranslation } from 'react-i18next'

import { formatPrice, localized } from '../lib/format.js'

/**
 * Services as a barbershop price board: name, dotted leader, price; duration below.
 * `withDescriptions` adds each service's description line. `variant="sign"` is the dark
 * ink price sign (bone text, mustard prices) for use on ink bands; the default is plain
 * rows on paper.
 */
export default function PriceBoard({ services, withDescriptions = false, variant = 'plain' }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const sign = variant === 'sign'

  return (
    <ul className={sign ? 'divide-y divide-dashed divide-bone/25' : 'divide-y divide-paper-line'}>
      {services.map((service) => (
        <li key={service.id} className={sign ? 'py-3.5' : 'py-4'}>
          <div className="flex items-baseline gap-3">
            <h3 className="text-lg md:text-[1.35rem]">{localized(service.name, lang)}</h3>
            <span
              aria-hidden="true"
              className={`min-w-6 flex-1 translate-y-[-0.3em] border-b-[3px] border-dotted ${sign ? 'border-bone/35' : 'border-muted/45'}`}
            />
            <p
              className={`font-display text-lg whitespace-nowrap tabular-nums md:text-[1.35rem] ${sign ? 'text-mustard' : 'text-oxblood'}`}
            >
              {formatPrice(service.price, lang)}
            </p>
          </div>
          <p className={`mt-1 text-sm ${sign ? 'text-bone-dim' : 'text-muted'}`}>
            {withDescriptions && service.description ? `${localized(service.description, lang)}. ` : ''}
            {t('services.durationMinutes', { minutes: service.duration_minutes })}
          </p>
        </li>
      ))}
    </ul>
  )
}
