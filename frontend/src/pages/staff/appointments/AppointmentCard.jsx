import { useTranslation } from 'react-i18next'

import StatusBadge from '../../../components/staff/StatusBadge.jsx'
import { mailHref, telHref } from '../../../lib/contacts.js'
import { formatPrice, localized } from '../../../lib/format.js'

const linkClass = 'inline-flex min-h-11 items-center underline underline-offset-2 break-all'

/**
 * One appointment. Everything from the customer is rendered as plain text; the contact
 * links come from backend-validated values only. `actions` is the action row (or nothing).
 */
export default function AppointmentCard({ appointment, showBarber = false, actions = null }) {
  const { t, i18n } = useTranslation('staff')
  const lang = i18n.resolvedLanguage
  const a = appointment
  const phone = telHref(a.customer_phone)
  const email = mailHref(a.customer_email)
  const erased = !a.customer_name && !a.customer_phone && !a.customer_email
  const dimmed = a.status === 'cancelled' || a.status === 'no_show'

  return (
    <article className={`border border-paper-line bg-white p-4 ${dimmed ? 'opacity-80' : ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="font-display text-2xl leading-none font-bold">
          {a.time}
          <span className="text-ink/60">–{a.end_time}</span>
        </p>
        <StatusBadge status={a.status} />
      </div>

      <p className="mt-2 font-semibold">{localized(a.service_name, lang)}</p>
      <p className="text-sm text-ink/80">
        {formatPrice(a.price, lang)} · {t('appointments.card.minutes', { count: a.duration_minutes })}
        {a.after_hours && (
          <span className="ml-2 border border-muted px-1.5 py-0.5 text-xs font-semibold text-muted uppercase">
            {t('appointments.card.afterHours')}
          </span>
        )}
      </p>
      {showBarber && <p className="mt-1 text-sm text-ink/80">{t('appointments.card.barber', { name: a.barber_name })}</p>}

      <div className="mt-3 border-t border-paper-line pt-3">
        <p className="font-medium">{a.customer_name || '—'}</p>
        {erased ? (
          <p className="text-sm text-ink/70">{t('appointments.card.removed')}</p>
        ) : (
          <ul className="text-[0.95rem]">
            <li>
              <span className="sr-only">{t('appointments.card.phone')}: </span>
              {phone ? (
                <a href={phone} className={linkClass}>
                  {a.customer_phone}
                </a>
              ) : (
                '—'
              )}
            </li>
            {(email || a.customer_email) && (
              <li>
                <span className="sr-only">{t('appointments.card.email')}: </span>
                {email ? (
                  <a href={email} className={linkClass}>
                    {a.customer_email}
                  </a>
                ) : (
                  a.customer_email
                )}
              </li>
            )}
          </ul>
        )}
        {a.note && (
          <p className="mt-2 text-sm whitespace-pre-line">
            <span className="font-semibold">{t('appointments.card.note')}: </span>
            {a.note}
          </p>
        )}
        <p className="mt-2 text-xs text-ink/60">
          {a.source === 'online' ? t('appointments.card.sourceOnline') : t('appointments.card.sourceBarber')}
        </p>
      </div>

      {actions}
    </article>
  )
}
