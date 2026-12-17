/*
  What a staff member may do with an appointment, as the screen offers it. The backend
  enforces the same rules (services/appointments.py) and has the last word; this only
  decides which buttons to show.
*/
const OPEN = ['pending', 'confirmed']
const STEP = 5
const MIN_DURATION = 15

/**
 * The actions to offer, in display order. `account` is the signed-in account
 * ({ barber_id, is_admin }); `nowLocal` is the shop-local { date: 'YYYY-MM-DD', time: 'HH:MM' }.
 * Possible values: 'confirm', 'complete', 'no_show', 'came', 'cancel', 'shorten'.
 */
export function allowedActions(appointment, account, nowLocal) {
  if (!account) return []
  if (!account.is_admin && appointment.barber_id !== account.barber_id) return []

  const started = `${appointment.date} ${appointment.time}` <= `${nowLocal.date} ${nowLocal.time}`
  const actions = []
  if (appointment.status === 'pending') actions.push('confirm')
  if (appointment.status === 'confirmed' && started) actions.push('complete', 'no_show')
  // The backend completes past days by itself; who did not come can still be noted.
  if (appointment.status === 'completed') actions.push('no_show')
  // Marked by mistake: back to completed.
  if (appointment.status === 'no_show') actions.push('came')
  if (OPEN.includes(appointment.status)) {
    if (shorterDurations(appointment).length > 0) actions.push('shorten')
    actions.push('cancel')
  }
  return actions
}

/** Durations (minutes) an open appointment can be shortened to: 15 up to current - 5, step 5. */
export function shorterDurations(appointment) {
  if (!OPEN.includes(appointment.status)) return []
  const options = []
  for (let minutes = MIN_DURATION; minutes <= appointment.duration_minutes - STEP; minutes += STEP) {
    options.push(minutes)
  }
  return options
}
