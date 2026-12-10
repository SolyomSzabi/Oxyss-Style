import { useEffect, useState } from 'react'

import { api } from './api.ts'
import { prefetched } from './prefetched.ts'

/** What useApi() returns; pages and their parts pass it around whole. */
export interface Query<T> {
  data: T | null
  error: unknown
  loading: boolean
  reload: () => void
}

/**
 * GET `path` on mount (and when it changes); null fetches nothing.
 * A prefetched answer shows until the fresh one arrives.
 */
export function useApi<T>(path: string | null): Query<T> {
  // The result remembers which request it belongs to, so a new path (or a reload) reads
  // as loading without resetting state inside the effect.
  const [attempt, setAttempt] = useState(0)
  const key = path ? `${attempt}:${path}` : null
  const [result, setResult] = useState<{ key: string | null; data: T | null; error: unknown }>(() => {
    const data = path ? prefetched<T>(path) : null
    return { key: data && key, data, error: null }
  })

  useEffect(() => {
    if (!key || !path) return undefined
    let cancelled = false
    api<T>(path).then(
      (data) => !cancelled && setResult({ key, data, error: null }),
      (error: unknown) => !cancelled && setResult({ key, data: null, error }),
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
