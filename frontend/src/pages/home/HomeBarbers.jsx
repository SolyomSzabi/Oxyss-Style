import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useApi } from '../../lib/useApi.js'

export default function HomeBarbers() {
  const { t } = useTranslation()
  const { data } = useApi('/barbers')

  // Nothing to say without barbers; the booking page explains errors.
  if (!data?.length) return null

  return (
    <section aria-labelledby="barbers-title" className="bg-wall text-led">
      <div className="mx-auto max-w-6xl px-5 py-20">
        <h2 id="barbers-title" className="text-4xl font-bold md:text-5xl">
          {t('home.barbers.title')}
        </h2>
        <ul className="mt-10 grid gap-x-8 gap-y-12 grid-cols-2 lg:grid-cols-4">
          {data.map((barber) => (
            <li key={barber.id}>
              <div className="aspect-[4/5] overflow-hidden bg-wall-deep">
                {barber.image_url ? (
                  <img src={barber.image_url} alt="" className="h-full w-full object-cover" loading="lazy" />
                ) : (
                  <span aria-hidden="true" className="flex h-full items-center justify-center font-display text-7xl text-wall-line">
                    {barber.name.charAt(0)}
                  </span>
                )}
              </div>
              <h3 className="mt-4 text-xl font-semibold md:text-2xl">{barber.name}</h3>
              <Link
                to={`/booking?barber=${encodeURIComponent(barber.id)}`}
                className="mt-2 inline-flex min-h-11 items-center text-led underline decoration-neon decoration-2 underline-offset-4"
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
