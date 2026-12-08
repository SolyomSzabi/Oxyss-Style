import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import salon from '../../assets/shop-floor.jpg'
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

const textLink = 'inline-flex min-h-11 items-center font-semibold underline decoration-oxblood decoration-2 underline-offset-4'

/*
  Two layouts from one markup. Desktop: text and patches on the left, a tall photo on the
  right. Phone: the text column dissolves (display: contents) so its parts and the photo
  can be reordered: title, subtitle, a wide photo with the open-status patch stuck on it,
  then a full-width booking button and one row of small links. The photo shows on the
  first screen and the booking button sits under the thumb.
*/
export default function HomeHero() {
  const { t } = useTranslation()
  const [lead, place] = splitTitle(t('home.hero.title'))
  const status = useOpenStatus()

  const statusPatch = (className = '') => (
    <Patch variant="green" className={className}>
      <Patch.Big>{status.label}</Patch.Big>
      {status.detail}
    </Patch>
  )

  return (
    <section className="site-container grid items-center pt-6 pb-10 md:grid-cols-[1.05fr_1fr] md:gap-12 md:py-16 lg:gap-16">
      <div className="contents md:block md:min-w-0">
        <h1 className="order-1 text-[2.15rem] leading-[0.98] min-[400px]:text-[2.5rem] sm:text-6xl lg:text-7xl 2xl:text-8xl">
          {lead}
          {place && <span className="block text-oxblood">{place}</span>}
        </h1>
        <RacingStripes className="order-2 my-4 md:my-6" />
        <p className="order-3 max-w-[34ch] text-ink-2 sm:text-xl md:text-lg">{t('home.hero.subtitle')}</p>

        <div className="order-5 mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 md:mt-8 md:gap-y-4">
          <Link to="/booking" className="btn-primary min-h-14 w-full px-6 text-lg sm:w-auto sm:px-7 sm:text-xl">
            {t('home.hero.bookNow')}
          </Link>
          <a href="#prices" className={textLink}>
            {t('home.hero.seePrices')}
          </a>
          {/* On a phone the place patch is gone; the map is one tap away here instead. */}
          <a href={SHOP.mapsUrl} target="_blank" rel="noopener noreferrer" className={`${textLink} md:hidden`}>
            {t('home.hero.directions')}
          </a>
        </div>
        {/* The phone stays a readable, one-line number (not squeezed into a patch). */}
        <p className="order-6 mt-2 text-ink-2 md:mt-5">
          {t('home.closing.call')}{' '}
          <a
            href={SHOP.phoneHref}
            className="py-2 font-semibold whitespace-nowrap tabular-nums underline decoration-oxblood decoration-2 underline-offset-4"
          >
            {SHOP.phoneDisplay}
          </a>
        </p>

        {/* What people look for first: are you open and where. */}
        <ul className="mt-9 hidden flex-wrap gap-3 sm:gap-4 md:flex">
          <li>{statusPatch()}</li>
          <li>
            <Patch as="a" variant="oxblood" href={SHOP.mapsUrl} target="_blank" rel="noopener noreferrer">
              {t('home.hero.place.kind')}
              <Patch.Big>{t('home.hero.place.name')}</Patch.Big>
              {t('home.hero.place.region')}
            </Patch>
          </li>
        </ul>
      </div>

      <div className="relative order-4 mt-7 mr-2 min-w-0 md:mt-0 md:mr-0 md:mb-0">
        <FramedPhoto src={salon} alt={t('home.hero.photoAlt')} loading="eager" aspect="aspect-[16/10] md:aspect-[4/5]" />
        <RacePlate className="absolute bottom-9 left-[-2.2rem] max-md:hidden!" />
        {/* Stuck on the photo's corner like a sticker, on phones only. */}
        {statusPatch('absolute! -right-1 -bottom-6 size-24! rotate-6 p-3! text-[0.68rem]! md:hidden!')}
      </div>
    </section>
  )
}
