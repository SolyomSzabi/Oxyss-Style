/*
  The staff session lives in sessionStorage only: it is gone when the tab closes and
  every tab signs in on its own. The key is named in the cookie policy; do not rename.
*/
export const SESSION_KEY = 'oxyss_staff_session'

// Treat the token as expired a little early, so a request never races the expiry.
const SAFETY_MARGIN_MS = 60 * 1000

function store() {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

function validAccount(account) {
  return (
    account !== null &&
    typeof account === 'object' &&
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
export function loadSession(now = Date.now()) {
  let parsed
  try {
    parsed = JSON.parse(store()?.getItem(SESSION_KEY) ?? 'null')
  } catch {
    clearSession()
    return null
  }
  if (parsed === null) return null
  const ok =
    typeof parsed === 'object' &&
    typeof parsed.token === 'string' &&
    parsed.token !== '' &&
    Number.isFinite(parsed.expiresAt) &&
    parsed.expiresAt > now &&
    validAccount(parsed.account)
  if (!ok) {
    clearSession()
    return null
  }
  return { token: parsed.token, expiresAt: parsed.expiresAt, account: parsed.account }
}

function persist(session) {
  try {
    store()?.setItem(SESSION_KEY, JSON.stringify(session))
  } catch {
    // storage blocked: the session still holds in memory for this tab
  }
  return session
}

/** Builds the session from a login response and stores it. Returns the session. */
export function saveSession({ access_token: token, expires_in: expiresIn, account }, now = Date.now()) {
  return persist({ token, expiresAt: now + expiresIn * 1000 - SAFETY_MARGIN_MS, account })
}

/** The same session with a fresher account (from GET /auth/me), stored again. */
export function withAccount(session, account) {
  return persist({ ...session, account })
}
