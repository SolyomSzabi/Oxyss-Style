import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { localeFor } from './format.js'
import { openingStatus, weekdayName } from './hours.js'

/**
 * Whether the shop is open right now, refreshed every minute.
 * Returns `{ open, text, label, detail }`: `text` is the full sentence ("Open until
 * 19:00" / "Closed now, opens tomorrow at 9:00"), `label` and `detail` are the short
 * halves used on the open-status patch ("Open" + "until 19:00").
 */
export function useOpenStatus() {
  const { t, i18n } = useTranslation()
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])

  const status = openingStatus(now)
  if (status.open) {
    const time = `${status.closesAt}:00`
    return {
      open: true,
      text: t('hours.openUntil', { time }),
      label: t('hours.openShort'),
      detail: t('hours.untilShort', { time }),
    }
  }

  const time = `${status.opensAt}:00`
  const label = t('hours.closedShort')
  if (status.daysAhead === 0) {
    return { open: false, text: t('hours.opensToday', { time }), label, detail: t('hours.todayShort', { time }) }
  }
  if (status.daysAhead === 1) {
    return { open: false, text: t('hours.opensTomorrow', { time }), label, detail: t('hours.tomorrowShort', { time }) }
  }
  const day = weekdayName(status.daysAhead, localeFor(i18n.resolvedLanguage), now)
  return { open: false, text: t('hours.opensOn', { day, time }), label, detail: t('hours.onShort', { day, time }) }
}
