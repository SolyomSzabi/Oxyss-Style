import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import heroImage from '../../assets/hero2.jpg'
import LedBars from '../../components/LedBars.jsx'
import OpenStatus from '../../components/OpenStatus.jsx'
import { SHOP } from '../../lib/shop.js'

/*
  A cluster of ceiling light bars in a band above the headline. Positions are relative
  to that band (start bottom-left, rising to the right), so they never cross the text;
  the first ones start off the left edge of the page like the bars in the photo do.
*/
const BARS = [
  { left: '-40%', top: '92%', length: 'min(48%, 300px)' },
  { left: '-8%', top: '100%', length: 'min(40%, 260px)' },
  { left: '14%', top: '86%', length: 'min(26%, 170px)' },
  { left: '30%', top: '98%', length: 'min(18%, 110px)' },
]

export default function HomeHero() {
  const { t } = useTranslation()

  return (
    <section className="relative isolate flex min-h-[calc(100svh-4rem)] flex-col overflow-hidden bg-wall text-bone">
      <img
        src={heroImage}
        alt=""
        className="absolute inset-y-0 right-0 -z-10 h-full w-full object-cover opacity-40 md:w-[62%] md:opacity-100"
      />
      {/* The photo fades into the wall colour so the text side stays calm. */}
      <div className="absolute inset-0 -z-10 bg-linear-to-r from-wall via-wall/85 to-wall/10 md:from-[38%] md:via-wall/45 md:via-[52%] md:to-transparent md:to-[78%]" />

      <div className="site-container flex flex-1 flex-col justify-center pt-12 pb-16">
        <div className="relative mb-8 h-28 md:h-32" aria-hidden="true">
          <LedBars bars={BARS} switchOn clip={false} />
        </div>
        <h1 className="max-w-[12ch] text-5xl font-bold sm:text-6xl lg:text-7xl 2xl:text-8xl">{t('home.hero.title')}</h1>
        <p className="mt-6 max-w-[38ch] text-lg text-bone-dim sm:text-xl 2xl:text-2xl">{t('home.hero.subtitle')}</p>
        <div className="mt-10 flex flex-wrap items-center gap-4">
          <Link
            to="/booking"
            className="inline-flex min-h-12 items-center bg-neon px-6 text-lg font-semibold text-white transition-colors hover:bg-neon-hover"
          >
            {t('home.hero.bookNow')}
          </Link>
          <a
            href="#prices"
            className="inline-flex min-h-12 items-center px-2 text-lg text-bone underline decoration-bone-dim underline-offset-4 hover:decoration-bone"
          >
            {t('home.hero.seePrices')}
          </a>
        </div>
      </div>

      {/* What people look for first: are you open, where are you, how do I call. */}
      <div className="border-t border-wall-line bg-wall-deep/80 backdrop-blur-sm">
        <div className="site-container grid gap-x-10 gap-y-3 py-5 text-sm sm:grid-cols-3 md:text-base">
          <OpenStatus />
          <a
            href={SHOP.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-bone-dim transition-colors hover:text-bone"
          >
            {t('home.hero.address')}
          </a>
          <a href={SHOP.phoneHref} className="font-semibold text-bone tabular-nums sm:justify-self-end">
            {SHOP.phoneDisplay}
          </a>
        </div>
      </div>
    </section>
  )
}
