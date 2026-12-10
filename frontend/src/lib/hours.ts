/*
  Opening hours in shop time (Europe/Bucharest). Must match OPENING_HOURS in
  backend/app/services/schedule.py. Weekday: 0 = Monday ... 6 = Sunday.
*/
export const SHOP_TIME_ZONE = 'Europe/Bucharest'

/** Hours by weekday; a closed day is missing. */
type WeekHours = Partial<Record<number, [from: number, to: number]>>

export const OPENING_HOURS: WeekHours = {
  0: [9, 19],
  1: [9, 19],
  2: [9, 19],
  3: [9, 19],
  4: [9, 19],
  5: [9, 13],
}

// After closing, services with an after-hours price can still be booked (hours, shop time).
// Must match AFTER_HOURS in backend/app/services/schedule.py.
export const AFTER_HOURS: WeekHours = {
  0: [19, 21],
  1: [19, 21],
  2: [19, 21],
  3: [19, 21],
  4: [19, 21],
  5: [13, 15],
}

const WEEKDAY_INDEX: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 }

function shopClock(now: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: SHOP_TIME_ZONE,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  return {
    weekday: WEEKDAY_INDEX[get('weekday')] ?? 0,
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
  }
}

/**
 * Whether the shop is open now, and when that changes.
 * Returns { open: true, closesAt } or { open: false, opensAt, daysAhead }
 * where times are hours (e.g. 19) and daysAhead counts from today (0 = later today).
 */
export function openingStatus(now = new Date()) {
  const { weekday, minutes } = shopClock(now)
  const today = OPENING_HOURS[weekday]
  if (today && minutes >= today[0] * 60 && minutes < today[1] * 60) {
    return { open: true, closesAt: today[1] }
  }
  for (let ahead = 0; ahead <= 7; ahead += 1) {
    const hours = OPENING_HOURS[(weekday + ahead) % 7]
    if (!hours) continue
    if (ahead === 0 && minutes >= hours[0] * 60) continue
    return { open: false, opensAt: hours[0], daysAhead: ahead }
  }
  return { open: false, opensAt: null, daysAhead: null }
}

/** The weekday name `daysAhead` days from now, in the shop's time zone. */
export function weekdayName(daysAhead: number, locale: string, now = new Date()) {
  const later = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000)
  return new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: SHOP_TIME_ZONE }).format(later)
}
