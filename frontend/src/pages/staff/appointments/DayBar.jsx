import { useTranslation } from 'react-i18next'

import { addDays, formatDay, isIsoDate, shopToday } from '../../../lib/dates.js'
import { localeFor } from '../../../lib/format.js'

const arrow =
  'inline-flex min-h-11 min-w-11 items-center justify-center border border-ink text-xl transition-colors hover:bg-ink hover:text-bone'

/**
 * The day view header in one row: previous, the date (tap it to pick another with the
 * browser's own date picker), next and "today".
 */
export default function DayBar({ date, onChange, className = '' }) {
  const { t, i18n } = useTranslation('staff')
  const locale = localeFor(i18n.resolvedLanguage)
  const today = shopToday()

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <button type="button" className={arrow} aria-label={t('appointments.day.prev')} onClick={() => onChange(addDays(date, -1))}>
        ‹
      </button>
      <label className="relative flex min-h-11 min-w-0 flex-1 items-center justify-center border border-paper-line bg-white px-2">
        {/* Short on phones ("sze, dec. 2."), long from md up. */}
        <span className="truncate text-center text-base font-bold first-letter:uppercase md:hidden">
          {formatDay(date, locale, { weekday: 'short', day: 'numeric', month: 'short' })}
        </span>
        <span className="hidden truncate text-center text-xl font-bold first-letter:uppercase md:inline">
          {formatDay(date, locale, { weekday: 'long', day: 'numeric', month: 'long' })}
        </span>
        <input
          type="date"
          value={date}
          aria-label={t('appointments.day.date')}
          onChange={(event) => isIsoDate(event.target.value) && onChange(event.target.value)}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </label>
      <button type="button" className={arrow} aria-label={t('appointments.day.next')} onClick={() => onChange(addDays(date, 1))}>
        ›
      </button>
      <button
        type="button"
        disabled={date === today}
        onClick={() => onChange(today)}
        className="inline-flex min-h-11 items-center border border-ink px-3 font-medium transition-colors hover:bg-ink hover:text-bone disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-inherit"
      >
        {t('appointments.day.today')}
      </button>
    </div>
  )
}
