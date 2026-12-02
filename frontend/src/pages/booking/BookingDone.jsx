import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { formatPrice, localeFor, localized } from '../../lib/format.js'
import { SHOP } from '../../lib/shop.js'
import { formatDay } from '../../lib/dates.js'

/** Shown after a successful booking, from the server's answer (never from the form). */
export default function BookingDone({ appointment }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const headingRef = useRef(null)

  // Move focus to the confirmation so screen readers announce it.
  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  return (
    <section className="max-w-2xl">
      <h2 ref={headingRef} tabIndex={-1} className="text-4xl font-bold focus:outline-none md:text-5xl">
        {t('booking.done.title')}
      </h2>
      <p className="mt-4 text-lg">{t('booking.done.text')}</p>

      <dl className="mt-8 grid gap-4 border-l-2 border-neon pl-5 sm:grid-cols-2">
        <Item label={t('booking.summary.when')} value={`${formatDay(appointment.date, localeFor(lang))}, ${appointment.time}–${appointment.end_time}`} />
        <Item label={t('booking.summary.barber')} value={appointment.barber_name} />
        <Item label={t('booking.summary.service')} value={localized(appointment.service_name, lang)} />
        <Item label={t('booking.summary.price')} value={formatPrice(appointment.price, lang)} />
      </dl>

      <p className="mt-8">
        {t('booking.done.change')}{' '}
        <a href={SHOP.phoneHref} className="font-semibold whitespace-nowrap underline underline-offset-2">
          {SHOP.phoneDisplay}
        </a>
      </p>
      <Link to="/" className="mt-8 inline-flex min-h-12 items-center bg-wall px-6 font-semibold text-bone hover:bg-wall-deep">
        {t('booking.done.home')}
      </Link>
    </section>
  )
}

function Item({ label, value }) {
  return (
    <div>
      <dt className="text-sm text-vein">{label}</dt>
      <dd className="font-display text-xl font-semibold">{value}</dd>
    </div>
  )
}
