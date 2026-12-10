import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import Logo from '../../components/Logo.jsx'
import OpenStatus from '../../components/OpenStatus.jsx'
import { photo } from '../../lib/photos.ts'
import { SHOP } from '../../lib/shop.ts'

/* The photo opens along the scissors in the logo; see .hero in index.css. */
export default function HomeHero() {
  const { t } = useTranslation()

  return (
    <section className="hero">
      <div className="hero-rest">
        <Logo label={null} className="hero-logo" />
      </div>
      <div className="hero-photo">
        <div className="hero-drift absolute inset-0">
          {/* scripts/prerender.js preloads it with the same sizes. */}
          <img
            {...photo('shop-motorcycle')}
            sizes="(width >= 64rem) 65vw, 100vw"
            alt={t('home.hero.photoAlt')}
            fetchPriority="high"
            className="salon-tone"
          />
          <div className="absolute inset-0 bg-paper/40" />
        </div>
        <Logo label={null} className="hero-logo" />
      </div>
      <div aria-hidden="true" className="hero-seam" />

      <div className="relative site-container pb-12 lg:pb-0">
        <div className="lg:max-w-[29rem]">
          <h1 className="text-3xl xl:text-4xl">
            <span className="cut-in cut-in--now block">{t('home.hero.title')}</span>
          </h1>
          <p className="mt-3 max-w-[40ch] text-ink-2 lg:text-lg">{t('home.hero.subtitle')}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 lg:mt-7">
            <Link to="/booking" className="btn-primary min-h-14 w-full px-8 text-lg sm:w-auto">
              {t('home.hero.bookNow')}
            </Link>
            <Link to="/services" className="text-link">
              {t('home.hero.seePrices')}
            </Link>
            <a href={SHOP.phoneHref} className="text-link tabular-nums">
              {SHOP.phoneDisplay}
            </a>
          </div>
          <OpenStatus className="mt-3 text-sm lg:mt-4" />
        </div>
      </div>
    </section>
  )
}
