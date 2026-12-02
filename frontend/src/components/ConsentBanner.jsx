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
      className="fixed inset-x-0 bottom-0 z-50 border-t border-wall-line bg-wall-deep text-led"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-5 md:flex-row md:items-center md:gap-8">
        <div className="max-w-2xl">
          <h2 id="consent-title" className="text-lg font-semibold">
            {t('consent.title')}
          </h2>
          <p className="mt-1 text-sm text-led-dim">
            {t('consent.text')}{' '}
            <Link to="/cookies" className="text-led underline underline-offset-2">
              {t('consent.policy')}
            </Link>
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-3 md:ml-auto">
          <button
            type="button"
            onClick={() => choose(true)}
            className="min-h-11 bg-neon px-5 font-semibold text-white transition-colors hover:bg-neon-hover"
          >
            {t('consent.allowGoogle')}
          </button>
          <button
            type="button"
            onClick={() => choose(false)}
            className="min-h-11 border border-led-dim px-5 font-semibold text-led transition-colors hover:border-led"
          >
            {t('consent.necessaryOnly')}
          </button>
        </div>
      </div>
    </section>
  )
}
