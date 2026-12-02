import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import LedBars from '../../components/LedBars.jsx'
import { SHOP } from '../../lib/shop.js'

// The neon cove light, crossing the empty upper right so it never meets the text.
const BARS = [{ left: '58%', top: '42%', length: '50%', neon: true }]

export default function HomeClosing() {
  const { t } = useTranslation()

  return (
    <section aria-labelledby="closing-title" className="relative overflow-hidden bg-wall text-led">
      <LedBars bars={BARS} className="hidden md:block" />
      <div className="relative site-container flex flex-col gap-8 py-20 md:flex-row md:items-end md:justify-between md:py-28">
        <div>
          <h2 id="closing-title" className="max-w-[16ch] text-4xl font-bold md:text-6xl">
            {t('home.closing.title')}
          </h2>
          <p className="mt-4 text-lg text-led-dim">
            {t('home.closing.call')}{' '}
            <a
              href={SHOP.phoneHref}
              className="font-semibold whitespace-nowrap text-led tabular-nums underline decoration-led-dim underline-offset-4 hover:decoration-led"
            >
              {SHOP.phoneDisplay}
            </a>
          </p>
        </div>
        <Link
          to="/booking"
          className="inline-flex min-h-14 items-center self-start bg-neon px-8 text-lg font-semibold text-white transition-colors hover:bg-neon-hover md:self-auto"
        >
          {t('home.hero.bookNow')}
        </Link>
      </div>
    </section>
  )
}
