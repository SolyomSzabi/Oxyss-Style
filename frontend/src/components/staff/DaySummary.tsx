import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import type { daySummary } from '../../lib/daySummary.ts'
import { formatPrice } from '../../lib/format.ts'

/** The day in one line: bookings, free time and expected takings (only when `showRevenue`). */
export default function DaySummary({ summary, showRevenue }: { summary: ReturnType<typeof daySummary>; showRevenue: boolean }) {
  const { t, i18n } = useTranslation('staff')
  const { bookings, left, freeMinutes, revenue } = summary
  const h = Math.floor((freeMinutes ?? 0) / 60)
  const m = (freeMinutes ?? 0) % 60
  const free = h === 0 ? 'm' : m === 0 ? 'h' : 'hm'

  return (
    <dl aria-label={t('appointments.summary.label')} className="flex flex-wrap gap-x-5 gap-y-0.5 text-sm">
      <Item name={t('appointments.summary.bookings')}>
        {bookings}
        {left > 0 && left < bookings && <span className="font-normal"> ({t('appointments.summary.left', { count: left })})</span>}
      </Item>
      {freeMinutes !== null && (
        <Item name={t('appointments.summary.free')}>{t(`appointments.summary.time.${free}`, { h, m })}</Item>
      )}
      {showRevenue && <Item name={t('appointments.summary.revenue')}>{formatPrice(revenue, i18n.resolvedLanguage)}</Item>}
    </dl>
  )
}

function Item({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex gap-1.5">
      <dt className="text-ink/70">{name}</dt>
      <dd className="font-semibold">{children}</dd>
    </div>
  )
}
