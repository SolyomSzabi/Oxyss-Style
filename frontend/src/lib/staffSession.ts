import type { Account, LoginAnswer } from '../api/types.ts'
import { IS_DEMO } from './demoMode.ts'

export interface StaffSession {
  token: string
  /** Milliseconds since the epoch. */
  expiresAt: number
  account: Account
}

/*
  The staff session lives in sessionStorage only: it is gone when the tab closes and
  every tab signs in on its own. The key is named in the cookie policy; do not rename.
*/
export const SESSION_KEY = IS_DEMO ? 'oxyss_demo_session' : 'oxyss_staff_session'

// Treat the token as expired a little early, so a request never races the expiry.
const SAFETY_MARGIN_MS = 60 * 1000

function store() {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

function validAccount(value: unknown): value is Account {
  if (value === null || typeof value !== 'object') return false
  const account = value as Record<string, unknown>
  return (
    typeof account.username === 'string' &&
    typeof account.barber_id === 'string' &&
    typeof account.is_admin === 'boolean' &&
    (account.barber_name === null || typeof account.barber_name === 'string')
  )
}

export function clearSession() {
  try {
    store()?.removeItem(SESSION_KEY)
  } catch {
    // storage blocked: nothing to clear
  }
}

/** { token, expiresAt, account } from sessionStorage, or null (malformed or expired values are dropped). */
export function loadSession(now = Date.now()): StaffSession | null {
  // sessionStorage can hold anything: nothing is trusted before it is checked below.
  let parsed: Record<string, unknown> | null
  try {
    parsed = JSON.parse(store()?.getItem(SESSION_KEY) ?? 'null')
  } catch {
    clearSession()
    return null
  }
  if (parsed === null) return null
  const { token, expiresAt, account } = parsed
  if (
    typeof token === 'string' &&
    token !== '' &&
    typeof expiresAt === 'number' &&
    Number.isFinite(expiresAt) &&
    expiresAt > now &&
    validAccount(account)
  ) {
    return { token, expiresAt, account }
  }
  clearSession()
  return null
}

function persist(session: StaffSession) {
  try {
    store()?.setItem(SESSION_KEY, JSON.stringify(session))
  } catch {
    // storage blocked: the session still holds in memory for this tab
  }
  return session
}

/** Builds the session from a login response and stores it. Returns the session. */
export function saveSession(
  { access_token: token, expires_in: expiresIn, account }: Omit<LoginAnswer, 'token_type'>,
  now = Date.now(),
) {
  return persist({ token, expiresAt: now + expiresIn * 1000 - SAFETY_MARGIN_MS, account })
}

/** The same session with a fresher account (from GET /auth/me), stored again. */
export function withAccount(session: StaffSession, account: Account) {
  return persist({ ...session, account })
}
