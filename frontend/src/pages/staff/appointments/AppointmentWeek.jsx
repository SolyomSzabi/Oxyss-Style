import { useTranslation } from 'react-i18next'

import { groupBy } from '../../../lib/appointmentList.js'
import { timing, useCategoryOf } from '../../../lib/categories.ts'
import { formatDay, shopNowTime, shopToday } from '../../../lib/dates.ts'
import { localeFor } from '../../../lib/format.ts'
import { useMediaQuery } from '../../../lib/useMediaQuery.js'
import AppointmentCard from './AppointmentCard.jsx'

/**
 * A week of appointments (already filtered and sorted). Phones: a list grouped by day,
 * days without appointments left out. Wide screens: seven columns, Monday to Sunday.
 */
export default function AppointmentWeek({ days, items, renderActions }) {
  const { t, i18n } = useTranslation('staff')
  const locale = localeFor(i18n.resolvedLanguage)
  const wide = useMediaQuery('(min-width: 64rem)')
  const byDay = new Map(groupBy(items, (item) => item.date).map((group) => [group.key, group.items]))
  const heading = (day) => formatDay(day, locale, { weekday: 'long', day: 'numeric', month: 'long' })
  const categoryOf = useCategoryOf()
  const now = { date: shopToday(), time: shopNowTime() }
  const card = (item, compact = false) => (
    <AppointmentCard
      key={item.id}
      appointment={item}
      showBarber
      compact={compact}
      category={categoryOf(item)}
      when={timing(item, now)}
      actions={renderActions?.(item)}
    />
  )

  if (wide) {
    return (
      <div className="grid grid-cols-7 gap-3">
        {days.map((day) => (
          <section key={day} aria-label={heading(day)} className="min-w-0 space-y-3">
            <h3 className="border-b-2 border-ink pb-1 text-sm first-letter:uppercase">
              {formatDay(day, locale, { weekday: 'short', day: 'numeric' })}
            </h3>
            {(byDay.get(day) ?? []).map((item) => card(item, true))}
            {!byDay.has(day) && <p className="text-ink/50">{t('appointments.week.noneDay')}</p>}
          </section>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {days
        .filter((day) => byDay.has(day))
        .map((day) => (
          <section key={day} aria-label={heading(day)} className="space-y-3">
            <h3 className="border-b-2 border-ink pb-1 text-lg first-letter:uppercase">{heading(day)}</h3>
            {byDay.get(day).map((item) => card(item))}
          </section>
        ))}
    </div>
  )
}
