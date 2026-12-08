import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import PageHeader from '../../components/PageHeader.jsx'
import PriceBoard from '../../components/PriceBoard.jsx'
import PriceSign from '../../components/PriceSign.jsx'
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
            <div className="space-y-12">
              {CATEGORIES.map((category) => {
                const services = data.filter((s) => s.category === category)
                if (!services.length) return null
                return (
                  <section key={category} aria-labelledby={`cat-${category}`}>
                    <PriceSign>
                      <h2 id={`cat-${category}`} className="text-3xl md:text-4xl">
                        {t(`services.page.categories.${category}`)}
                      </h2>
                      <div className="mt-3">
                        <PriceBoard services={services} withDescriptions variant="sign" />
                      </div>
                    </PriceSign>
                  </section>
                )
              })}
            </div>

            <aside className="mr-2 self-start border-2 border-ink bg-bone p-6 shadow-[6px_6px_0_var(--color-ink)] lg:sticky lg:top-24">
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
    </>
  )
}
