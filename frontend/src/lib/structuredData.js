import { faqItems } from './faq.js'
import { localized } from './format.js'
import { pageUrl } from './pageMeta.js'
import { SHOP } from './shop.js'

const CATEGORIES = ['men', 'women', 'children']

/**
 * The business as schema.org data, for search engines and assistants. Search engines want
 * it to repeat what the page shows, so prices only go on the services page and the
 * barbers on the home page. `priceList` is what usePriceList returns, or null.
 */
export function businessData(path, lang, t, priceList) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'HairSalon',
    '@id': `${SHOP.siteUrl}/#salon`,
    name: 'Oxyss',
    alternateName: 'Oxyss Style',
    legalName: 'OXY STYLE S.R.L.',
    description: t('meta.description'),
    url: pageUrl(lang, '/'),
    image: `${SHOP.siteUrl}/share.jpg`,
    logo: `${SHOP.siteUrl}/apple-touch-icon.png`,
    telephone: SHOP.phoneHref.replace('tel:', ''),
    email: SHOP.email,
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Str. Ratinului 959',
      addressLocality: 'Crasna',
      addressRegion: 'Sălaj',
      addressCountry: 'RO',
    },
    geo: { '@type': 'GeoCoordinates', ...SHOP.geo },
    hasMap: SHOP.mapsUrl,
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
        opens: '09:00',
        closes: '19:00',
      },
      { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Saturday', opens: '09:00', closes: '13:00' },
    ],
    currenciesAccepted: 'RON',
    paymentAccepted: 'Cash, Credit Card',
    sameAs: SHOP.social.map((s) => s.href),
    potentialAction: { '@type': 'ReserveAction', target: pageUrl(lang, '/booking') },
  }

  if (path === '/' && priceList) {
    data.employee = priceList.barbers.map((barber) => ({
      '@type': 'Person',
      name: barber.name,
      description: t(`barberBios.${barber.id}`, { defaultValue: '' }) || undefined,
    }))
  }

  if (path === '/services' && priceList) {
    const prices = priceList.services.flatMap((s) => Object.values(s.offers).map((o) => o.price))
    data.priceRange = `${Math.min(...prices)}–${Math.max(...prices)} RON`
    data.hasOfferCatalog = {
      '@type': 'OfferCatalog',
      name: t('services.page.title'),
      itemListElement: CATEGORIES.map((category) => ({
        '@type': 'OfferCatalog',
        name: t(`services.page.categories.${category}`),
        itemListElement: priceList.services
          .filter((s) => s.category === category)
          .flatMap((service) =>
            priceList.barbers
              .filter((barber) => service.offers[barber.id])
              .map((barber) => ({
                '@type': 'Offer',
                price: service.offers[barber.id].price,
                priceCurrency: 'RON',
                offeredBy: { '@type': 'Person', name: barber.name },
                itemOffered: {
                  '@type': 'Service',
                  name: localized(service.name, lang),
                  description: localized(service.description, lang) || undefined,
                },
              })),
          ),
      })).filter((group) => group.itemListElement.length > 0),
    }
  }

  return data
}

/** The questions on the services page as schema.org data. */
export function faqData(lang, t, priceList) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqItems(t, lang, priceList).map(({ question, answer }) => ({
      '@type': 'Question',
      name: question,
      acceptedAnswer: { '@type': 'Answer', text: answer },
    })),
  }
}
