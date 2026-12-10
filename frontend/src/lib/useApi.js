import { useEffect, useState } from 'react'

import { api } from './api.js'
import { prefetched } from './prefetched.js'

/**
 * GET `path` on mount (and when it changes). Returns { data, error, loading, reload }.
 * A prefetched answer shows until the fresh one arrives.
 */
export function useApi(path) {
  // The result remembers which request it belongs to, so a new path (or a reload) reads
  // as loading without resetting state inside the effect.
  const [attempt, setAttempt] = useState(0)
  const key = path ? `${attempt}:${path}` : null
  const [result, setResult] = useState(() => {
    const data = path ? prefetched(path) : null
    return { key: data && key, data, error: null }
  })

  useEffect(() => {
    if (!key) return undefined
    let cancelled = false
    api(path).then(
      (data) => !cancelled && setResult({ key, data, error: null }),
      (error) => !cancelled && setResult({ key, data: null, error }),
    )
    return () => {
      cancelled = true
    }
  }, [key, path])

  const current = result.key === key
  return {
    data: current ? result.data : null,
    error: current ? result.error : null,
    loading: Boolean(path) && !current,
    reload: () => setAttempt((n) => n + 1),
  }
}
