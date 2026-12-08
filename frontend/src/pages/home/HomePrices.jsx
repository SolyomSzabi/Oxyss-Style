import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import PriceBoard from '../../components/PriceBoard.jsx'
import PriceSign from '../../components/PriceSign.jsx'
import { useApi } from '../../lib/useApi.js'

const SHOWN = 5

/** The price sign: a dark board on an ink band, lit by a neon line along its top edge. */
export default function HomePrices() {
  const { t } = useTranslation()
  const { data, error, loading } = useApi('/services')

  return (
    <section id="prices" aria-labelledby="prices-title" className="neon-edge-t relative scroll-mt-16 bg-ink text-bone">
      <div className="site-container py-14 md:py-20">
        <PriceSign className="mx-auto max-w-3xl">
          <h2 id="prices-title" className="text-center text-4xl md:text-5xl">
            {t('home.prices.title')}
          </h2>
          <p className="mx-auto mt-3 max-w-[48ch] text-center text-mustard">{t('home.prices.text')}</p>
          <div className="mt-6" aria-live="polite" aria-busy={loading}>
            {loading && <p className="text-bone-dim">{t('common.loading')}</p>}
            {error && <p>{t('home.prices.error')}</p>}
            {data && <PriceBoard services={data.slice(0, SHOWN)} variant="sign" />}
          </div>
          <div className="mt-6 text-center">
            <Link to="/services" className="btn-secondary btn-secondary--on-ink min-h-11 px-5 text-sm">
              {t('home.prices.all')}
            </Link>
          </div>
        </PriceSign>
      </div>
    </section>
  )
}
