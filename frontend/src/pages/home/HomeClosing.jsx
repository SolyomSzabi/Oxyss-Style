import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import bikeImage from '../../assets/hero.jpg'
import LonghornSkull from '../../components/LonghornSkull.jsx'
import { SHOP } from '../../lib/shop.js'

/*
  The page ends where the shop's character is: the longhorn skull from the reception
  desk as a neon sign, and the custom bike against the stone wall. Mirrors the hero:
  photo on the left here, text on the right.
*/
export default function HomeClosing() {
  const { t } = useTranslation()

  return (
    <section aria-labelledby="closing-title" className="relative isolate overflow-hidden bg-wall text-led">
      <img
        src={bikeImage}
        alt=""
        loading="lazy"
        className="absolute inset-y-0 left-0 -z-10 h-full w-full object-cover object-[50%_60%] opacity-30 md:w-[48%] md:opacity-100"
      />
      <div className="absolute inset-0 -z-10 bg-linear-to-l from-wall via-wall/85 to-wall/20 md:from-[50%] md:via-wall/50 md:via-[62%] md:to-transparent md:to-[90%]" />

      <div className="site-container grid py-20 md:min-h-[38rem] md:grid-cols-2 md:py-28">
        <div className="md:col-start-2 md:self-center md:pl-8">
          <LonghornSkull className="w-40 md:w-52" />
          <h2 id="closing-title" className="mt-8 max-w-[14ch] text-4xl font-bold md:text-6xl">
            {t('home.closing.title')}
          </h2>
          <p className="mt-4 max-w-[40ch] text-lg text-led-dim">{t('home.closing.text')}</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
            <Link
              to="/booking"
              className="inline-flex min-h-14 items-center bg-neon px-8 text-lg font-semibold text-white transition-colors hover:bg-neon-hover"
            >
              {t('home.hero.bookNow')}
            </Link>
            <p className="text-led-dim">
              {t('home.closing.call')}{' '}
              <a
                href={SHOP.phoneHref}
                className="font-semibold whitespace-nowrap text-led tabular-nums underline decoration-led-dim underline-offset-4 hover:decoration-led"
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
