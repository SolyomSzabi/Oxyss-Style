import { useTranslation } from 'react-i18next'

import { bundleTotals } from '../../lib/bundle.js'
import { formatPrice, localeFor, localized } from '../../lib/format.js'
import { formatDay } from '../../lib/dates.js'

/** What has been chosen so far; each line links back to its step. `services` are booked
    together, so duration and price are their sums (the slot price wins after hours). */
export default function BookingSummary({ barber, services, date, time, slotPrice, onEdit, className = '' }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const totals = services ? bundleTotals(services) : null
  const price = slotPrice ?? totals?.price

  const rows = [
    { step: 'barber', label: t('booking.summary.barber'), value: barber?.name },
    {
      step: 'service',
      label: t('booking.summary.service', { count: services?.length ?? 1 }),
      value: services && services.map((s) => localized(s.name, lang)).join(' + '),
    },
    {
      step: 'time',
      label: t('booking.summary.when'),
      value: date && time ? `${formatDay(date, localeFor(lang))}, ${time}` : null,
    },
  ]

  return (
    <aside aria-labelledby="summary-title" className={`border-2 border-ink bg-ink p-6 text-bone shadow-[6px_6px_0_var(--color-oxblood)] lg:sticky lg:top-24 lg:self-start ${className}`}>
      <h2 id="summary-title" className="text-2xl">{t('booking.summary.title')}</h2>
      <dl className="mt-4 space-y-3">
        {rows.map((row) => (
          <div key={row.step} className="flex items-baseline justify-between gap-4 border-b border-ink-line pb-3">
            <div>
              <dt className="text-sm text-bone-dim">{row.label}</dt>
              <dd className="font-semibold">{row.value || '—'}</dd>
            </div>
            {row.value && (
              <button type="button" onClick={() => onEdit(row.step)} className="min-h-11 text-sm underline underline-offset-2">
                {t('booking.summary.change')}
              </button>
            )}
          </div>
        ))}
      </dl>
      {totals && (
        <p className="mt-4 flex items-baseline justify-between">
          <span className="text-bone-dim">
            {t('services.durationMinutes', { minutes: totals.duration })}
          </span>
          <span className="font-display text-3xl text-mustard tabular-nums">{formatPrice(price, lang)}</span>
        </p>
      )}
      <p className="mt-2 text-sm text-bone-dim">{t('booking.summary.payAtShop')}</p>
    </aside>
  )
}
