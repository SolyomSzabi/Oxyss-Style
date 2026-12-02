import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useApi } from '../../lib/useApi.js'

export default function HomeBarbers() {
  const { t } = useTranslation()
  const { data } = useApi('/barbers')

  // Nothing to say without barbers; the booking page explains errors.
  if (!data?.length) return null

  return (
    <section aria-labelledby="barbers-title" className="bg-wall text-bone">
      <div className="site-container py-20">
        <h2 id="barbers-title" className="text-4xl font-bold md:text-5xl">
          {t('home.barbers.title')}
        </h2>
        <ul className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 md:gap-x-6 lg:grid-cols-4">
          {data.map((barber) => (
            <li key={barber.id} className="flex flex-col">
              {barber.image_url ? (
                <>
                  <img src={barber.image_url} alt="" loading="lazy" className="aspect-[4/5] w-full bg-wall-deep object-cover" />
                  <h3 className="mt-4 text-2xl font-semibold">{barber.name}</h3>
                </>
              ) : (
                // No photo yet: the name itself is the card, lit by one ceiling bar.
                <div className="relative flex aspect-[4/3] flex-col justify-end overflow-hidden border border-wall-line bg-wall-deep p-4 sm:p-5">
                  <span aria-hidden="true" className="led-bar top-10 right-[-12%] w-1/2" />
                  <h3 className="text-xl font-bold sm:text-3xl">{barber.name}</h3>
                </div>
              )}
              <Link
                to={`/booking?barber=${encodeURIComponent(barber.id)}`}
                className="mt-3 inline-flex min-h-11 items-center self-start text-bone underline decoration-neon decoration-2 underline-offset-4"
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
