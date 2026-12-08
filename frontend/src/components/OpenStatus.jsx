import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { localeFor } from '../lib/format.js'
import { openingStatus, weekdayName } from '../lib/hours.js'

/** "Open until 19:00" / "Closed, opens tomorrow at 9:00", refreshed every minute. */
export default function OpenStatus({ className = '' }) {
  const { t, i18n } = useTranslation()
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])

  const status = openingStatus(now)
  let text
  if (status.open) {
    text = t('hours.openUntil', { time: `${status.closesAt}:00` })
  } else if (status.daysAhead === 0) {
    text = t('hours.opensToday', { time: `${status.opensAt}:00` })
  } else if (status.daysAhead === 1) {
    text = t('hours.opensTomorrow', { time: `${status.opensAt}:00` })
  } else {
    const day = weekdayName(status.daysAhead, localeFor(i18n.resolvedLanguage), now)
    text = t('hours.opensOn', { day, time: `${status.opensAt}:00` })
  }

  return (
    <p className={`flex items-center gap-2.5 ${className}`}>
      <span
        aria-hidden="true"
        className={`inline-block h-2.5 w-2.5 rounded-full ${
          status.open ? 'bg-oxblood shadow-[0_0_10px_rgb(227_22_91/0.9)]' : 'bg-bone-dim'
        }`}
      />
      {text}
    </p>
  )
}
