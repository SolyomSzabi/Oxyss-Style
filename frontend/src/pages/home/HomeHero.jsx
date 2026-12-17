import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import Logo from '../../components/Logo.jsx'
import OpenStatus from '../../components/OpenStatus.jsx'
import { photo } from '../../lib/photos.ts'
import { SHOP } from '../../lib/shop.ts'

const iconProps = {
  'aria-hidden': true,
  viewBox: '0 0 24 24',
  className: 'mt-0.5 h-4 w-4 shrink-0 text-oak',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
}

/*
  The photo fills the whole hero. On load it opens from a cut along the scissors in the
  logo, while the logo's two halves slide together; see .hero in index.css.
*/
export default function HomeHero() {
  const { t } = useTranslation()

  return (
    <section className="hero">
      <div className="hero-photo">
        <div className="hero-drift absolute inset-0">
          {/* scripts/prerender.js preloads it with the same sizes. */}
          <img {...photo('hero2')} sizes="100vw" alt={t('home.hero.photoAlt')} fetchPriority="high" />
        </div>
        <div className="hero-scrim" />
      </div>
      <div aria-hidden="true" className="hero-seam" />
      <div className="hero-half">
        <Logo label={null} className="hero-logo" />
      </div>
      <div className="hero-half hero-half--rest">
        <Logo label={null} className="hero-logo" />
      </div>
      {/* "Welcome to Oxyss Style": the logo drawn above is the middle word. */}
      <h1 className="hero-title">
        <span className="hero-welcome cut-in cut-in--now">{t('home.hero.welcome')}</span>{' '}
        <span className="sr-only">Oxyss</span>{' '}
        <span className="hero-style cut-in cut-in--now">Style</span>
      </h1>

      <div className="relative site-container pb-10 lg:pb-0">
        <div className="hero-text lg:max-w-[30rem]">
          <p className="text-xl font-semibold">{t('home.hero.title')}</p>
          <p className="mt-2 max-w-[40ch] text-ink-2 lg:text-lg">{t('home.hero.subtitle')}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link to="/booking" className="btn-primary min-h-14 w-full px-8 text-lg sm:w-auto">
              {t('home.hero.bookNow')}
            </Link>
            <Link to="/services" className="text-link">
              {t('home.hero.seePrices')}
            </Link>
          </div>
          <ul className="mt-6 grid gap-2 text-sm text-ink-2">
            <li className="flex gap-2.5">
              <svg {...iconProps}>
                <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
                <circle cx="12" cy="9.5" r="2.5" />
              </svg>
              <a href={SHOP.mapsUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
                {t('footer.contactInfo.address')}
              </a>
            </li>
            <li className="flex gap-2.5">
              <svg {...iconProps}>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
              <span>
                {t('footer.contactInfo.hours.weekdays')}
                <br />
                {t('footer.contactInfo.hours.saturday')}
              </span>
            </li>
            <li className="flex gap-2.5">
              <svg {...iconProps}>
                <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />
              </svg>
              <a href={SHOP.phoneHref} className="tabular-nums hover:underline">
                {SHOP.phoneDisplay}
              </a>
            </li>
          </ul>
          <OpenStatus className="mt-3 text-sm" />
        </div>
      </div>
    </section>
  )
}
