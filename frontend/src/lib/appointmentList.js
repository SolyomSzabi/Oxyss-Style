/** Pure helpers for the appointments list: filter, sort, group. */

/**
 * Client-side filtering (the API is always asked for the whole range).
 * `status` '' means any. Cancelled ones show only when asked for, or when picked as the status.
 */
export function filterAppointments(items, { status = '', showCancelled = false } = {}) {
  return items.filter((item) => {
    if (status) return item.status === status
    return showCancelled || item.status !== 'cancelled'
  })
}

/** Oldest first: by date, then start time, then barber. */
export function sortAppointments(items) {
  return [...items].sort(
    (a, b) =>
      a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.barber_name.localeCompare(b.barber_name),
  )
}

/** [{ key, items }] groups in first-seen order of `keyOf`. */
export function groupBy(items, keyOf) {
  const groups = new Map()
  for (const item of items) {
    const key = keyOf(item)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(item)
  }
  return [...groups].map(([key, list]) => ({ key, items: list }))
}
