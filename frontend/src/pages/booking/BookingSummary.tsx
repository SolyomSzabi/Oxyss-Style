import { useTranslation } from 'react-i18next'

import type { Barber, Service } from '../../api/types.ts'
import { bundleTotals } from '../../lib/bundle.ts'
import { formatPrice, localeFor, localized } from '../../lib/format.ts'
import { formatDay } from '../../lib/dates.ts'

/** The steps the customer can go back to. */
export type EditableStep = 'barber' | 'service' | 'time'

interface BookingSummaryProps {
  barber: Barber | null
  services: Service[] | null
  date: string | null
  time: string | null
  slotPrice: number | null
  onEdit: (step: EditableStep) => void
  className?: string
}

/** What has been chosen so far; each line links back to its step. `services` are booked
    together, so duration and price are their sums (the slot price wins after hours). */
export default function BookingSummary({
  barber,
  services,
  date,
  time,
  slotPrice,
  onEdit,
  className = '',
}: BookingSummaryProps) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const totals = services ? bundleTotals(services) : null

  const rows: { step: EditableStep; label: string; value: string | null | undefined }[] = [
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
    <aside aria-labelledby="summary-title" className={`rounded-lg bg-paper-2 p-6 text-ink lg:sticky lg:top-28 lg:self-start ${className}`}>
      <h2 id="summary-title" className="text-2xl">{t('booking.summary.title')}</h2>
      <dl className="mt-4 space-y-3">
        {rows.map((row) => (
          <div key={row.step} className="border-b border-paper-line pb-3">
            <dt className="text-sm text-muted">{row.label}</dt>
            <dd className="flex items-baseline justify-between gap-4">
              <span className="font-semibold">{row.value || '—'}</span>
              {row.value && (
                <button type="button" onClick={() => onEdit(row.step)} className="min-h-11 shrink-0 text-sm underline underline-offset-2">
                  {t('booking.summary.change')}
                </button>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {totals && (
        <p className="mt-4 flex items-baseline justify-between">
          <span className="text-muted">
            {t('services.durationMinutes', { minutes: totals.duration })}
          </span>
          <span className="text-3xl font-semibold tabular-nums">{formatPrice(slotPrice ?? totals.price, lang)}</span>
        </p>
      )}
      <p className="mt-2 text-sm text-muted">{t('booking.summary.payAtShop')}</p>
    </aside>
  )
}
