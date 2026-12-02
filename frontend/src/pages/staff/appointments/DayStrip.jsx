import { useTranslation } from 'react-i18next'

import { addDays, formatDay, shopToday, weekDays } from '../../../lib/dates.js'
import { localeFor } from '../../../lib/format.js'

const arrow =
  'inline-flex min-h-11 min-w-11 items-center justify-center border border-wall text-xl transition-colors hover:bg-wall hover:text-bone'

/**
 * Previous/next, "today" and the week of the chosen day as a strip of buttons.
 * `step` is how many days the arrows move (1 for the day view, 7 for the week view);
 * `onPick` is what tapping a day of the strip does (default: same as the arrows).
 */
export default function DayStrip({ date, onChange, onPick = onChange, step = 1 }) {
  const { t, i18n } = useTranslation('staff')
  const locale = localeFor(i18n.resolvedLanguage)
  const today = shopToday()
  const days = weekDays(date)

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={arrow}
          aria-label={t(step === 1 ? 'appointments.day.prev' : 'appointments.week.prev')}
          onClick={() => onChange(addDays(date, -step))}
        >
          ‹
        </button>
        <h2 className="min-w-0 flex-1 text-center text-lg font-bold first-letter:uppercase md:text-xl">
          {step === 1
            ? formatDay(date, locale, { weekday: 'long', day: 'numeric', month: 'long' })
            : `${formatDay(days[0], locale, { day: 'numeric', month: 'short' })} – ${formatDay(days[6], locale, { day: 'numeric', month: 'short' })}`}
        </h2>
        <button
          type="button"
          className={arrow}
          aria-label={t(step === 1 ? 'appointments.day.next' : 'appointments.week.next')}
          onClick={() => onChange(addDays(date, step))}
        >
          ›
        </button>
        <button
          type="button"
          disabled={date === today}
          onClick={() => onChange(today)}
          className="inline-flex min-h-11 items-center border border-wall px-3 font-medium transition-colors hover:bg-wall hover:text-bone disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-inherit"
        >
          {t('appointments.day.today')}
        </button>
      </div>

      <ul aria-label={t('appointments.day.pick')} className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const selected = step === 1 && day === date
          return (
            <li key={day}>
              <button
                type="button"
                aria-pressed={selected}
                aria-current={day === today ? 'date' : undefined}
                onClick={() => onPick(day)}
                className={`flex min-h-14 w-full flex-col items-center justify-center border text-sm leading-tight transition-colors ${
                  selected ? 'border-wall bg-wall text-bone' : 'border-greige bg-white hover:border-wall'
                } ${day === today && !selected ? 'border-b-2 border-b-neon' : ''}`}
              >
                <span className="text-xs uppercase">
                  {formatDay(day, locale, { weekday: 'short' })}
                </span>
                <span className="text-lg font-bold">{Number(day.slice(8))}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
