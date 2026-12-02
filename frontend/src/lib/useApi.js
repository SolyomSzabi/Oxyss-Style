import { useEffect, useState } from 'react'

import { api } from './api.js'

/** GET `path` on mount (and when it changes). Returns { data, error, loading }. */
export function useApi(path) {
  // The result remembers which path it belongs to, so a new path reads as loading
  // without resetting state inside the effect.
  const [result, setResult] = useState({ path: null, data: null, error: null })

  useEffect(() => {
    if (!path) return undefined
    let cancelled = false
    api(path).then(
      (data) => !cancelled && setResult({ path, data, error: null }),
      (error) => !cancelled && setResult({ path, data: null, error }),
    )
    return () => {
      cancelled = true
    }
  }, [path])

  const current = result.path === path
  return {
    data: current ? result.data : null,
    error: current ? result.error : null,
    loading: Boolean(path) && !current,
  }
}
