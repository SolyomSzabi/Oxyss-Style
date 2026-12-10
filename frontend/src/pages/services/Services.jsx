import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import PageHeader from '../../components/PageHeader.jsx'
import PriceBoard from '../../components/PriceBoard.jsx'
import { SHOP } from '../../lib/shop.js'
import { usePriceList } from '../../lib/usePriceList.js'
import Faq from './Faq.jsx'

const CATEGORIES = ['men', 'women', 'children']

export default function Services() {
  const { t } = useTranslation()
  const { data, error, loading } = usePriceList()

  return (
    <>
      <PageHeader title={t('services.page.title')} intro={t('services.page.intro')} />

      <div className="site-container py-16 md:py-20" aria-live="polite" aria-busy={loading}>
        {loading && <p className="text-muted">{t('common.loading')}</p>}
        {error && (
          <p className="max-w-prose text-lg">
            {t('services.page.error')}{' '}
            <a href={SHOP.phoneHref} className="font-semibold underline underline-offset-2">
              {SHOP.phoneDisplay}
            </a>
          </p>
        )}

        {data && (
          <div className="grid gap-16 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-20">
            <div className="space-y-16">
              {CATEGORIES.map((category) => {
                const services = data.services.filter((s) => s.category === category)
                if (!services.length) return null
                return (
                  <section key={category} aria-labelledby={`cat-${category}`}>
                    <h2 id={`cat-${category}`} className="border-b-2 border-ink pb-3 text-3xl">
                      {t(`services.page.categories.${category}`)}
                    </h2>
                    <PriceBoard
                      services={services}
                      barbers={data.barbers}
                      labelledBy={`cat-${category}`}
                      withDescriptions
                    />
                  </section>
                )
              })}
            </div>

            <aside className="self-start bg-paper-2 p-6 md:p-8 lg:sticky lg:top-28">
              <h2 className="text-2xl">{t('services.page.noteTitle')}</h2>
              <p className="mt-3">{t('services.page.note')}</p>
              <Link
                to="/booking"
                className="btn-primary mt-6 min-h-12 px-6"
              >
                {t('home.hero.bookNow')}
              </Link>
            </aside>
          </div>
        )}
      </div>

      <Faq priceList={data} />
    </>
  )
}
