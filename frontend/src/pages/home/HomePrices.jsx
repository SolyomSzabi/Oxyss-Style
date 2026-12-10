import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import PriceBoard from '../../components/PriceBoard.jsx'
import { usePriceList } from '../../lib/usePriceList.js'

// Two columns of about the same length: men's services next to women's and children's.
const COLUMNS = [['men'], ['women', 'children']]

/** The whole price list with every barber's prices, so nobody has to leave the home page for it. */
export default function HomePrices() {
  const { t } = useTranslation()
  const { data, error, loading } = usePriceList()

  return (
    <section id="prices" aria-labelledby="prices-title" className="site-container scroll-mt-20 py-20 md:py-28">
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
        <div>
          <h2 id="prices-title" className="text-4xl md:text-6xl">
            {t('home.prices.title')}
          </h2>
          <p className="mt-4 max-w-[52ch] text-ink-2">{t('home.prices.text')}</p>
        </div>
        <Link to="/services" className="text-link">
          {t('home.prices.all')}
        </Link>
      </div>

      <div className="mt-12" aria-live="polite" aria-busy={loading}>
        {loading && <p className="text-muted">{t('common.loading')}</p>}
        {error && <p>{t('home.prices.error')}</p>}
        {data && (
          <div className="grid gap-x-20 gap-y-12 lg:grid-cols-2">
            {COLUMNS.map((categories) => (
              <div key={categories[0]} className="space-y-12">
                {categories.map((category) => {
                  const services = data.services.filter((s) => s.category === category)
                  if (!services.length) return null
                  return (
                    <section key={category} aria-labelledby={`price-${category}`}>
                      <h3 id={`price-${category}`} className="border-b-2 border-ink pb-3 text-2xl">
                        {t(`services.page.categories.${category}`)}
                      </h3>
                      <PriceBoard services={services} barbers={data.barbers} labelledBy={`price-${category}`} />
                    </section>
                  )
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
