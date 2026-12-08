import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useConsent } from '../lib/consent.jsx'

export default function ConsentBanner() {
  const { t } = useTranslation()
  const { bannerOpen, choose } = useConsent()

  if (!bannerOpen) return null

  return (
    <section
      aria-labelledby="consent-title"
      className="fixed inset-x-0 bottom-0 z-50 border-t-[3px] border-mustard bg-ink text-bone"
    >
      <div className="site-container flex flex-col gap-4 py-5 md:flex-row md:items-center md:gap-8">
        <div className="max-w-2xl">
          <h2 id="consent-title" className="text-xl">
            {t('consent.title')}
          </h2>
          <p className="mt-1 text-sm text-bone-dim">
            {t('consent.text')}{' '}
            <Link to="/cookies" className="text-bone underline underline-offset-2">
              {t('consent.policy')}
            </Link>
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-3 md:ml-auto">
          <button
            type="button"
            onClick={() => choose(true)}
            className="btn-primary btn-primary--on-ink min-h-11 px-4 text-sm"
          >
            {t('consent.allowGoogle')}
          </button>
          <button
            type="button"
            onClick={() => choose(false)}
            className="btn-secondary btn-secondary--on-ink min-h-11 px-4 text-sm"
          >
            {t('consent.necessaryOnly')}
          </button>
        </div>
      </div>
    </section>
  )
}
