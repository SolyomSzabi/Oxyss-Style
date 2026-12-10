import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

import type { Account, LoginAnswer } from '../api/types.ts'
import { ApiError, type ApiOptions, api } from './api.ts'
import { type StaffSession, clearSession, loadSession, saveSession, withAccount } from './staffSession.ts'

type EndReason = 'ended' | 'expired' | 'signedOut'

interface StaffAuth {
  /** 'checking': a stored session is being confirmed with the server. */
  status: 'checking' | 'in' | 'out'
  endReason: EndReason | null
  account: Account | null
  isAdmin: boolean
  canManage: (barberId: string) => boolean
  login: (username: string, password: string) => Promise<Account>
  logout: () => Promise<void>
  expire: (reason?: EndReason) => void
  refreshMe: () => Promise<Account | null>
  /** An API call with the session's token; an expired session leads to the login page. */
  request: <T>(path: string, options?: ApiOptions) => Promise<T>
}

/*
  Staff sign-in state for the /staff subtree. The token lives in React state and in
  sessionStorage (read once at mount). It is never put in a URL, a log line or an
  error message.
*/
const AuthContext = createContext<StaffAuth | null>(null)

const LOGIN_PATH = '/staff/login'
const MAX_TIMEOUT_MS = 2 ** 31 - 1

async function callApi<T>(path: string, options?: ApiOptions): Promise<T> {
  try {
    return await api<T>(path, options)
  } catch (error) {
    // fetch() rejects with a TypeError when the server cannot be reached.
    if (error instanceof TypeError) throw new ApiError(0, null)
    throw error
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [session, setSession] = useState(() => loadSession())
  const [status, setStatus] = useState<StaffAuth['status']>(session ? 'checking' : 'out')
  // Why the last session ended; the login page explains it.
  const [endReason, setEndReason] = useState<EndReason | null>(null)

  // Always the latest values, for callbacks that must stay stable.
  const sessionRef = useRef(session)
  const navigateRef = useRef(navigate)
  const refreshRef = useRef<StaffAuth['refreshMe'] | null>(null)
  const locationRef = useRef(location)
  useEffect(() => {
    navigateRef.current = navigate
    locationRef.current = location
  })

  const apply = useCallback((next: StaffSession | null) => {
    sessionRef.current = next
    setSession(next)
  }, [])

  const expire = useCallback(
    (reason: EndReason = 'ended') => {
      clearSession()
      apply(null)
      setStatus('out')
      setEndReason(reason)
      const here = locationRef.current
      const from = here.pathname.startsWith(LOGIN_PATH) ? undefined : `${here.pathname}${here.search}`
      navigateRef.current(LOGIN_PATH, { replace: true, state: { from, reason } })
    },
    [apply],
  )

  const call = useCallback(
    async <T,>(path: string, options: ApiOptions | undefined, refreshOn403: boolean): Promise<T> => {
      const current = sessionRef.current
      if (!current) {
        expire('ended')
        throw new ApiError(401, null)
      }
      if (Date.now() >= current.expiresAt) {
        expire('expired')
        throw new ApiError(401, null)
      }
      try {
        return await callApi<T>(path, { ...options, token: current.token })
      } catch (error) {
        if (error instanceof ApiError) {
          // Only react if this is still the same session (not a newer sign-in).
          if (error.status === 401 && sessionRef.current?.token === current.token) expire('ended')
          if (error.status === 403 && refreshOn403) refreshRef.current?.()
        }
        throw error
      }
    },
    [expire],
  )

  const storeAccount = useCallback(
    (account: Account) => {
      const current = sessionRef.current
      if (current) apply(withAccount(current, account))
    },
    [apply],
  )

  const refreshMe = useCallback(async () => {
    try {
      const account = await call<Account>('/auth/me', undefined, false)
      storeAccount(account)
      return account
    } catch {
      return null
    }
  }, [call, storeAccount])

  useEffect(() => {
    refreshRef.current = refreshMe
  }, [refreshMe])

  const request = useCallback(<T,>(path: string, options?: ApiOptions) => call<T>(path, options, true), [call])

  // With a stored session, confirm it with the server before showing the panel.
  useEffect(() => {
    if (status !== 'checking') return undefined
    let cancelled = false
    call<Account>('/auth/me', undefined, false).then(
      (account) => {
        if (cancelled) return
        storeAccount(account)
        setStatus('in')
      },
      (error) => {
        if (cancelled) return
        // 401 already signed out. Any other failure (e.g. offline): keep the session.
        if (!(error instanceof ApiError && error.status === 401)) setStatus('in')
      },
    )
    return () => {
      cancelled = true
    }
  }, [status, call, storeAccount])

  // One timer until the token runs out, plus a check when the tab comes back.
  const expiresAt = session?.expiresAt
  useEffect(() => {
    if (!expiresAt) return undefined
    const timer = setTimeout(() => expire('expired'), Math.min(Math.max(expiresAt - Date.now(), 0), MAX_TIMEOUT_MS))
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() >= expiresAt) expire('expired')
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [expiresAt, expire])

  const login = useCallback(
    async (username: string, password: string) => {
      // Plain api(): a 401 here is "wrong password", not an ended session.
      const data = await callApi<LoginAnswer>('/auth/login', { method: 'POST', body: { username, password } })
      const next = saveSession(data)
      apply(next)
      setEndReason(null)
      setStatus('in')
      return next.account
    },
    [apply],
  )

  const logout = useCallback(async () => {
    const current = sessionRef.current
    if (current) {
      try {
        await callApi<null>('/auth/logout', { method: 'POST', token: current.token })
      } catch {
        // signing out locally is what matters
      }
    }
    clearSession()
    apply(null)
    setStatus('out')
    setEndReason('signedOut')
    navigateRef.current(LOGIN_PATH, { replace: true, state: { reason: 'signedOut' } })
  }, [apply])

  const account = session?.account ?? null
  const isAdmin = account?.is_admin === true
  const value = useMemo<StaffAuth>(
    () => ({
      status,
      endReason,
      account,
      isAdmin,
      canManage: (barberId) => isAdmin || (account !== null && barberId === account.barber_id),
      login,
      logout,
      expire,
      refreshMe,
      request,
    }),
    [status, endReason, account, isAdmin, login, logout, expire, refreshMe, request],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
