import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import lounge from '../../assets/shop-lounge.webp'
import FramedPhoto from '../../components/FramedPhoto.jsx'
import { SHOP } from '../../lib/shop.js'

/* The page ends in the lounge, under the green and red neon, with the booking button. */
export default function HomeClosing() {
  const { t } = useTranslation()

  return (
    <section aria-labelledby="closing-title" className="bg-ink text-bone">
      <div className="site-container grid items-center gap-12 py-16 md:grid-cols-[2fr_3fr] md:gap-16 md:py-24">
        <FramedPhoto
          src={lounge}
          alt={t('home.closing.photoAlt')}
          aspect="aspect-[4/3] md:aspect-[4/5]"
          onInk
          className="mr-2 md:mr-0"
        />
        <div>
          <h2 id="closing-title" className="max-w-[16ch] text-4xl md:text-6xl">
            {t('home.closing.title')}
          </h2>
          <p className="mt-4 max-w-[40ch] text-lg text-bone-dim">{t('home.closing.text')}</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
            <Link to="/booking" className="btn-primary btn-primary--on-ink min-h-14 px-7 text-lg">
              {t('home.hero.bookNow')}
            </Link>
            <p className="text-bone-dim">
              {t('home.closing.call')}{' '}
              <a
                href={SHOP.phoneHref}
                className="font-semibold whitespace-nowrap text-bone tabular-nums underline decoration-bone-dim underline-offset-4 hover:decoration-bone"
              >
                {SHOP.phoneDisplay}
              </a>
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
