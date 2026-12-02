import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import heroImage from '../../assets/hero2.jpg'
import LedBars from '../../components/LedBars.jsx'

// The ceiling's light bars, carried over the dark side above the headline.
const BARS = [
  { left: '2%', top: '17%', length: '16%' },
  { left: '5%', top: '19%', length: '22%' },
  { left: '25%', top: '15%', length: '11%' },
]

export default function HomeHero() {
  const { t } = useTranslation()

  return (
    <section className="relative isolate overflow-hidden bg-wall text-led">
      <img
        src={heroImage}
        alt=""
        className="absolute inset-y-0 right-0 -z-10 h-full w-full object-cover opacity-45 md:w-3/5 md:opacity-100"
      />
      {/* The photo fades into the wall colour so the text side stays calm. */}
      <div className="absolute inset-0 -z-10 bg-linear-to-r from-wall via-wall/85 to-wall/10 md:from-40% md:via-wall/40 md:via-55% md:to-transparent md:to-80%" />
      <LedBars bars={BARS} switchOn />

      <div className="site-container flex min-h-[calc(100svh-4rem)] flex-col justify-center py-20">
        <h1 className="max-w-[12ch] text-5xl font-bold sm:text-6xl lg:text-7xl 2xl:text-8xl">{t('home.hero.title')}</h1>
        <p className="mt-6 max-w-[38ch] text-lg text-led-dim sm:text-xl 2xl:text-2xl">{t('home.hero.subtitle')}</p>
        <div className="mt-10 flex flex-wrap items-center gap-4">
          <Link
            to="/booking"
            className="inline-flex min-h-12 items-center bg-neon px-6 text-lg font-semibold text-white transition-colors hover:bg-neon-hover"
          >
            {t('home.hero.bookNow')}
          </Link>
          <a href="#prices" className="inline-flex min-h-12 items-center px-2 text-lg text-led underline decoration-led-dim underline-offset-4 hover:decoration-led">
            {t('home.hero.seePrices')}
          </a>
        </div>
        <p className="mt-12 text-sm text-led-dim tabular-nums">
          {t('footer.contactInfo.hours.weekdays')}
          <br />
          {t('footer.contactInfo.hours.saturday')}
        </p>
      </div>
    </section>
  )
}
