import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import PriceBoard from '../../components/PriceBoard.jsx'
import { useApi } from '../../lib/useApi.js'

const SHOWN = 5

export default function HomePrices() {
  const { t } = useTranslation()
  const { data, error, loading } = useApi('/services')

  return (
    <section id="prices" aria-labelledby="prices-title" className="scroll-mt-16 bg-marble">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 md:grid-cols-[1fr_2fr] md:gap-16">
        <div>
          <h2 id="prices-title" className="text-4xl font-bold md:text-5xl">
            {t('home.prices.title')}
          </h2>
          <p className="mt-4 max-w-[34ch] text-lg">{t('home.prices.text')}</p>
          <Link to="/services" className="mt-6 inline-flex min-h-11 items-center font-semibold underline decoration-vein underline-offset-4">
            {t('home.prices.all')}
          </Link>
        </div>
        <div aria-live="polite" aria-busy={loading}>
          {loading && <p className="text-vein">{t('common.loading')}</p>}
          {error && <p>{t('home.prices.error')}</p>}
          {data && <PriceBoard services={data.slice(0, SHOWN)} />}
        </div>
      </div>
    </section>
  )
}
