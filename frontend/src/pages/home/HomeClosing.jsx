import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import lounge from '../../assets/shop-lounge.webp'
import { SHOP } from '../../lib/shop.js'

/* The page ends in the lounge with the booking button; the photo is cut like the hero's. */
export default function HomeClosing() {
  const { t } = useTranslation()

  return (
    <section aria-labelledby="closing-title" className="relative overflow-hidden bg-ink text-bone">
      <img
        src={lounge}
        alt={t('home.closing.photoAlt')}
        loading="lazy"
        className="salon-tone h-72 w-full object-cover object-[50%_60%] [clip-path:polygon(0_0,100%_0,100%_calc(100%-5rem),0_100%)] lg:absolute lg:inset-y-0 lg:right-0 lg:h-full lg:w-1/2 lg:[clip-path:polygon(0_0,100%_0,100%_100%,14rem_100%)]"
      />
      <div className="relative site-container pt-10 pb-20 lg:py-36">
        <div className="lg:w-1/2 lg:pr-10">
          <h2 id="closing-title" className="max-w-[14ch] text-4xl md:text-6xl">
            {t('home.closing.title')}
          </h2>
          <p className="mt-5 max-w-[40ch] text-lg text-bone-dim">{t('home.closing.text')}</p>
          <Link to="/booking" className="btn-primary btn-primary--on-ink mt-8 min-h-14 w-full px-8 text-lg sm:w-auto">
            {t('home.hero.bookNow')}
          </Link>
          <p className="mt-5 text-bone-dim">
            {t('home.closing.call')}{' '}
            <a href={SHOP.phoneHref} className="text-link whitespace-nowrap text-bone tabular-nums">
              {SHOP.phoneDisplay}
            </a>
          </p>
        </div>
      </div>
    </section>
  )
}
