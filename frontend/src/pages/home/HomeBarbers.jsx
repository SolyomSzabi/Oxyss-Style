import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import FramedPhoto from '../../components/FramedPhoto.jsx'
import { useApi } from '../../lib/useApi.js'

export default function HomeBarbers() {
  const { t } = useTranslation()
  const { data } = useApi('/barbers')

  // Nothing to say without barbers; the booking page explains errors.
  if (!data?.length) return null

  return (
    <section aria-labelledby="barbers-title" className="bg-paper-2">
      <div className="site-container py-16 md:py-20">
        <h2 id="barbers-title" className="text-4xl md:text-5xl">
          {t('home.barbers.title')}
        </h2>
        <ul className="mt-10 mr-2 grid grid-cols-2 gap-x-5 gap-y-10 md:gap-x-7 lg:grid-cols-4">
          {data.map((barber) => (
            <li key={barber.id} className="flex flex-col">
              {barber.image_url ? (
                <FramedPhoto src={barber.image_url} caption={<h3 className="text-xl">{barber.name}</h3>} aspect="aspect-[4/5]" />
              ) : (
                // No photo yet: the name itself is the card, stitched like a patch.
                <div className="relative grid aspect-[4/5] place-items-center rounded-2xl bg-oxblood p-6 text-center text-bone shadow-[6px_6px_0_var(--color-ink)]">
                  <span aria-hidden="true" className="pointer-events-none absolute inset-2 rounded-xl border-2 border-dashed border-bone/70" />
                  <h3 className="relative text-2xl sm:text-3xl">{barber.name}</h3>
                </div>
              )}
              <Link
                to={`/booking?barber=${encodeURIComponent(barber.id)}`}
                className="mt-5 inline-flex min-h-11 items-center self-start font-semibold underline decoration-oxblood decoration-2 underline-offset-4"
              >
                {t('home.barbers.book', { name: barber.name })}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
