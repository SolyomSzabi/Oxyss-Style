import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import motorcycle from '../../assets/shop-motorcycle.jpg'
import FramedPhoto from '../../components/FramedPhoto.jsx'
import Patch from '../../components/Patch.jsx'
import RacePlate from '../../components/RacePlate.jsx'
import RacingStripes from '../../components/RacingStripes.jsx'
import { useOpenStatus } from '../../lib/useOpenStatus.js'
import { SHOP } from '../../lib/shop.js'

/** Splits "Haircuts and shaves in Crasna" into the lead and its last word (set in oxblood). */
function splitTitle(title) {
  const index = title.lastIndexOf(' ')
  return index === -1 ? [title, ''] : [title.slice(0, index), title.slice(index + 1)]
}

export default function HomeHero() {
  const { t } = useTranslation()
  const [lead, place] = splitTitle(t('home.hero.title'))
  const status = useOpenStatus()
  // "+40 74 116 1016": the first two groups on one line, the rest on the next.
  const phoneParts = SHOP.phoneDisplay.split(' ')
  const phoneTop = phoneParts.slice(0, 2).join(' ')
  const phoneBottom = phoneParts.slice(2).join(' ')

  return (
    <section className="site-container grid items-center gap-12 py-10 md:grid-cols-[1.05fr_1fr] md:gap-12 md:py-16 lg:gap-16">
      <div className="min-w-0">
        <h1 className="text-[2.5rem] leading-[0.98] sm:text-6xl lg:text-7xl 2xl:text-8xl">
          {lead}
          {place && <span className="block text-oxblood">{place}</span>}
        </h1>
        <RacingStripes className="my-6" />
        <p className="max-w-[34ch] text-lg text-ink-2 sm:text-xl">{t('home.hero.subtitle')}</p>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
          <Link to="/booking" className="btn-primary min-h-14 px-6 text-lg sm:px-7 sm:text-xl">
            {t('home.hero.bookNow')}
          </Link>
          <a
            href="#prices"
            className="inline-flex min-h-12 items-center font-semibold underline decoration-oxblood decoration-2 underline-offset-4"
          >
            {t('home.hero.seePrices')}
          </a>
        </div>

        {/* What people look for first: are you open, where are you, how do I call. */}
        <ul className="mt-9 flex flex-wrap gap-3 sm:gap-4">
          <li>
            <Patch variant="green">
              <Patch.Big>{status.label}</Patch.Big>
              {status.detail}
            </Patch>
          </li>
          <li>
            <Patch as="a" variant="oxblood" href={SHOP.mapsUrl} target="_blank" rel="noopener noreferrer">
              {t('home.hero.place.kind')}
              <Patch.Big>{t('home.hero.place.name')}</Patch.Big>
              {t('home.hero.place.region')}
            </Patch>
          </li>
          <li>
            <Patch as="a" variant="mustard" href={SHOP.phoneHref} aria-label={t('home.hero.call', { phone: SHOP.phoneDisplay })}>
              <Patch.Big>{phoneTop}</Patch.Big>
              {phoneBottom}
            </Patch>
          </li>
        </ul>
      </div>

      <div className="relative mx-2 mb-8 min-w-0 md:mx-0 md:mb-0">
        <FramedPhoto src={motorcycle} alt={t('home.hero.photoAlt')} loading="eager" aspect="aspect-[5/4] md:aspect-[4/5]" />
        <RacePlate className="absolute bottom-[-1.6rem] left-3 md:bottom-9 md:left-[-2.2rem]" />
      </div>
    </section>
  )
}
