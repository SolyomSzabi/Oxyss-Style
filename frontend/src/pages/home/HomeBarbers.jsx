import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import Reveal from '../../components/Reveal.jsx'
import SectionTitle from '../../components/SectionTitle.jsx'
import { portrait } from '../../lib/photos.js'
import { useApi } from '../../lib/useApi.js'

export default function HomeBarbers() {
  const { t } = useTranslation()
  const { data } = useApi('/barbers')

  // Nothing to say without barbers; the booking page explains errors.
  if (!data?.length) return null

  return (
    <section aria-labelledby="barbers-title" className="site-container border-t border-paper-line py-20 md:py-28">
      <div className="grid gap-10 lg:grid-cols-[2fr_3fr] lg:gap-20">
        <SectionTitle id="barbers-title">
          {t('home.barbers.title')}
        </SectionTitle>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-10 md:gap-x-5">
          {data.map((barber, index) => (
            <Reveal as="li" key={barber.id} style={{ '--i': index }} className="flex flex-col items-start">
              {barber.image_url ? (
                <img {...portrait(barber.image_url)} sizes="(width >= 64rem) 25vw, 50vw" alt={t('home.barbers.photoAlt', { name: barber.name })} loading="lazy" className="cut-in block aspect-[4/5] w-full object-cover" />
              ) : (
                // No photo yet: the initial stands in for it.
                <div
                  aria-hidden="true"
                  className="grid aspect-[4/5] w-full place-items-center bg-paper-2 text-7xl font-semibold text-muted"
                >
                  {barber.name.charAt(0)}
                </div>
              )}
              <h3 className="mt-4 text-2xl">{barber.name}</h3>
              <p className="mt-1 max-w-[36ch] text-ink-2">{t(`barberBios.${barber.id}`, { defaultValue: '' })}</p>
              <Link to={`/booking?barber=${encodeURIComponent(barber.id)}`} className="text-link mt-auto">
                {t('home.barbers.book', { name: barber.name })}
              </Link>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  )
}
