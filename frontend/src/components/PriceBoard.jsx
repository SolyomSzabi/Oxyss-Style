import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { formatPrice, localized } from '../lib/format.ts'

/**
 * One category as a price list with a column per barber, from usePriceList. Barbers who do
 * nothing in the category get no column; a dash marks a single service they don't do.
 * A price opens the booking with that barber and service already chosen.
 * `labelledBy` is the id of the category heading.
 */
export default function PriceBoard({ services, barbers, labelledBy, withDescriptions = false }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const columns = barbers.filter((barber) => services.some((service) => service.offers[barber.id]))

  return (
    <table aria-labelledby={labelledBy} className="w-full">
      <thead>
        <tr className="border-b border-paper-line">
          <th scope="col" className="text-left text-sm font-medium text-muted">
            {t('services.page.service')}
          </th>
          {columns.map((barber) => (
            <th key={barber.id} scope="col" className="w-20 py-3 pl-3 text-right font-semibold sm:w-28">
              {barber.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {services.map((service) => {
          const minutes = new Set(Object.values(service.offers).map((offer) => offer.minutes))
          const sameTime = minutes.size === 1
          return (
            <tr key={service.id} className="border-b border-paper-line align-baseline">
              <th scope="row" className="py-3 text-left font-normal">
                <span className="block text-lg leading-snug font-medium">{localized(service.name, lang)}</span>
                {sameTime && (
                  <span className="block text-sm text-muted">
                    {t('services.durationMinutes', { minutes: [...minutes][0] })}
                  </span>
                )}
                {withDescriptions && service.description && (
                  <span className="block max-w-[60ch] text-sm text-muted">{localized(service.description, lang)}</span>
                )}
              </th>
              {columns.map((barber) => {
                const offer = service.offers[barber.id]
                return (
                  <td key={barber.id} className="py-3 pl-3 text-right whitespace-nowrap tabular-nums">
                    {offer ? (
                      // The padding makes a finger-sized target without making the row taller.
                      <Link
                        to={`/booking?barber=${encodeURIComponent(barber.id)}&services=${encodeURIComponent(service.id)}`}
                        aria-label={t('services.page.book', {
                          service: localized(service.name, lang),
                          barber: barber.name,
                          price: formatPrice(offer.price, lang),
                        })}
                        className="-my-2 -ml-2 inline-block py-2 pl-2 text-lg font-semibold text-oak underline decoration-oak/50 decoration-2 underline-offset-[0.3em] transition-colors hover:decoration-oak"
                      >
                        {formatPrice(offer.price, lang)}
                      </Link>
                    ) : (
                      <>
                        <span aria-hidden="true" className="text-muted">
                          –
                        </span>
                        <span className="sr-only">{t('services.page.notOffered')}</span>
                      </>
                    )}
                    {offer && !sameTime && (
                      <span className="block text-sm text-muted">
                        {t('services.durationMinutes', { minutes: offer.minutes })}
                      </span>
                    )}
                  </td>
                )
              })}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
