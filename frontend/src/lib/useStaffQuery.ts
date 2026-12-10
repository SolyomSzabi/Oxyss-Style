import { useCallback, useEffect, useState } from 'react'

import { useAuth } from './staffAuth.tsx'

/**
 * GET `path` as the signed-in staff member. Returns { data, error, loading, reload, setData }.
 *
 * - `path` null: nothing is fetched.
 * - A new path reads as loading; a reload or a poll keeps showing the old data.
 * - Answers of requests that were replaced or whose component is gone are ignored.
 * - `setData(updater)` swaps the current data (e.g. an item from a PATCH response).
 * - `pollMs`: refetch on that interval while the tab is visible, and when it comes back
 *   to the foreground.
 */
export function useStaffQuery<T>(path: string | null, { pollMs }: { pollMs?: number } = {}) {
  const { request } = useAuth()
  const [result, setResult] = useState<{ path: string | null; data: T | null; error: unknown }>({
    path: null,
    data: null,
    error: null,
  })
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => setTick((n) => n + 1), [])

  useEffect(() => {
    if (!path) return undefined
    let cancelled = false
    request<T>(path).then(
      (data) => {
        if (!cancelled) setResult({ path, data, error: null })
      },
      (error: unknown) => {
        if (cancelled) return
        // Keep what we have for this path (a failed poll must not blank the screen).
        setResult((previous) => ({ path, data: previous.path === path ? previous.data : null, error }))
      },
    )
    return () => {
      cancelled = true
    }
  }, [path, tick, request])

  useEffect(() => {
    if (!path || !pollMs) return undefined
    const visible = () => document.visibilityState === 'visible'
    const timer = setInterval(() => {
      if (visible()) reload()
    }, pollMs)
    const onReturn = () => {
      if (visible()) reload()
    }
    document.addEventListener('visibilitychange', onReturn)
    window.addEventListener('focus', onReturn)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onReturn)
      window.removeEventListener('focus', onReturn)
    }
  }, [path, pollMs, reload])

  const setData = useCallback(
    (updater: (data: T | null) => T | null) =>
      setResult((previous) => (previous.path === path ? { ...previous, data: updater(previous.data) } : previous)),
    [path],
  )

  const current = result.path === path
  return {
    data: current ? result.data : null,
    error: current ? result.error : null,
    loading: Boolean(path) && !current,
    reload,
    setData,
  }
}
