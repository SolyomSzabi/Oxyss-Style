import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import type { BookingConfirmation } from '../../api/types.ts'
import { formatPrice, localeFor, localized } from '../../lib/format.ts'
import { SHOP } from '../../lib/shop.ts'
import { formatDay } from '../../lib/dates.ts'

/** Shown after a successful booking, from the server's answer (never from the form). */
export default function BookingDone({ appointment }: { appointment: BookingConfirmation }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Move focus to the confirmation so screen readers announce it.
  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  return (
    <section className="max-w-2xl">
      <h2 ref={headingRef} tabIndex={-1} className="text-4xl focus:outline-none md:text-5xl">
        {t('booking.done.title')}
      </h2>
      <p className="mt-4 text-lg">{t('booking.done.text')}</p>

      <dl className="mt-8 grid gap-4 border-y border-paper-line py-6 sm:grid-cols-2">
        <Item label={t('booking.summary.when')} value={`${formatDay(appointment.date, localeFor(lang))}, ${appointment.time}–${appointment.end_time}`} />
        <Item label={t('booking.summary.barber')} value={appointment.barber_name} />
        <Item label={t('booking.summary.service', { count: appointment.service_ids.length })} value={localized(appointment.service_name, lang)} />
        <Item label={t('booking.summary.price')} value={formatPrice(appointment.price, lang)} />
      </dl>

      <p className="mt-8">
        {t('booking.done.change')}{' '}
        <a href={SHOP.phoneHref} className="font-semibold whitespace-nowrap underline underline-offset-2">
          {SHOP.phoneDisplay}
        </a>
      </p>
      <Link to="/" className="btn-secondary mt-8 min-h-12 px-6">
        {t('booking.done.home')}
      </Link>
    </section>
  )
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-xl font-semibold">{value}</dd>
    </div>
  )
}
