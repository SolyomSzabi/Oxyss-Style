import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import SectionTitle from '../../components/SectionTitle.jsx'
import { photo } from '../../lib/photos.ts'
import { SHOP } from '../../lib/shop.ts'

/* The page ends in the lounge with the booking button; the photo is cut like the hero's. */
export default function HomeClosing() {
  const { t } = useTranslation()

  return (
    <section aria-labelledby="closing-title" className="relative overflow-clip border-t border-paper-line">
      <div className="h-72 overflow-clip [clip-path:polygon(0_0,100%_0,100%_calc(100%-5rem),0_100%)] lg:absolute lg:inset-y-0 lg:right-0 lg:h-full lg:w-1/2 lg:[clip-path:polygon(0_0,100%_0,100%_100%,14rem_100%)]">
        {/* overflow-clip, not hidden: the zoom follows the page's scrolling. */}
        <img
          {...photo('shop-lounge')}
          sizes="(width >= 64rem) 50vw, 100vw"
          alt={t('home.closing.photoAlt')}
          loading="lazy"
          className="salon-tone zoom-out h-full w-full object-cover object-[50%_60%]"
        />
      </div>
      <div className="relative site-container pt-10 pb-20 lg:py-36">
        <div className="lg:w-1/2 lg:pr-10">
          <SectionTitle id="closing-title" className="max-w-[14ch]">
            {t('home.closing.title')}
          </SectionTitle>
          <p className="mt-5 max-w-[40ch] text-lg text-muted">{t('home.closing.text')}</p>
          <Link to="/booking" className="btn-primary mt-8 min-h-14 w-full px-8 text-lg sm:w-auto">
            {t('home.hero.bookNow')}
          </Link>
          <p className="mt-5 text-muted">
            {t('home.closing.call')}{' '}
            <a href={SHOP.phoneHref} className="text-link whitespace-nowrap text-ink tabular-nums">
              {SHOP.phoneDisplay}
            </a>
          </p>
        </div>
      </div>
    </section>
  )
}
