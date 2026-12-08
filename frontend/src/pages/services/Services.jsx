import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import PageHeader from '../../components/PageHeader.jsx'
import PriceBoard from '../../components/PriceBoard.jsx'
import { SHOP } from '../../lib/shop.js'
import { useApi } from '../../lib/useApi.js'

const CATEGORIES = ['men', 'women', 'children']

export default function Services() {
  const { t } = useTranslation()
  const { data, error, loading } = useApi('/services')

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
                const services = data.filter((s) => s.category === category)
                if (!services.length) return null
                return (
                  <section key={category} aria-labelledby={`cat-${category}`}>
                    <h2 id={`cat-${category}`} className="text-3xl font-bold md:text-4xl">
                      {t(`services.page.categories.${category}`)}
                    </h2>
                    <div className="mt-4">
                      <PriceBoard services={services} withDescriptions />
                    </div>
                  </section>
                )
              })}
            </div>

            <aside className="self-start border-l-2 border-oxblood pl-6 lg:sticky lg:top-24">
              <h2 className="text-2xl font-bold">{t('services.page.noteTitle')}</h2>
              <p className="mt-3">{t('services.page.note')}</p>
              <Link
                to="/booking"
                className="mt-6 inline-flex min-h-12 items-center bg-oxblood px-6 font-semibold text-bone transition-colors hover:bg-oxblood-hover"
              >
                {t('home.hero.bookNow')}
              </Link>
            </aside>
          </div>
        )}
      </div>
    </>
  )
}
