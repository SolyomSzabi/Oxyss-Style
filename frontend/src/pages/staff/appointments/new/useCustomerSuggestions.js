import { useEffect, useState } from 'react'

import { useAuth } from '../../../../lib/staffAuth.tsx'

const MIN_LENGTH = 2
const PAUSE_MS = 250 // ask once the typing pauses, not on every key

/**
 * Earlier customers whose name (or phone) contains `text`. The last answer stays shown
 * while the next one loads, so the list does not flicker; failures just show nothing.
 */
export function useCustomerSuggestions(text) {
  const { request } = useAuth()
  const [rows, setRows] = useState([])
  const query = text.trim()
  const active = query.length >= MIN_LENGTH

  useEffect(() => {
    if (!active) return undefined
    let cancelled = false
    const timer = setTimeout(() => {
      request(`/staff/customers?q=${encodeURIComponent(query)}`).then(
        (found) => !cancelled && setRows(Array.isArray(found) ? found : []),
        () => !cancelled && setRows([]),
      )
    }, PAUSE_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [active, query, request])

  return active ? rows : []
}
