import { beforeEach, describe, expect, it } from 'vitest'

import { SESSION_KEY, clearSession, loadSession, saveSession } from './staffSession.ts'

const account = { username: 'demo', barber_id: 'demo-1', barber_name: 'Demo', is_admin: false }

beforeEach(() => sessionStorage.clear())

describe('staffSession', () => {
  it('stores a session 60 seconds short of the token lifetime', () => {
    const session = saveSession({ access_token: 'tok', expires_in: 3600, account }, 1_000_000)
    expect(session.expiresAt).toBe(1_000_000 + 3_600_000 - 60_000)
    expect(loadSession(1_000_001)).toEqual({ token: 'tok', expiresAt: session.expiresAt, account })
  })

  it('drops expired sessions', () => {
    saveSession({ access_token: 'tok', expires_in: 3600, account }, 1_000_000)
    expect(loadSession(1_000_000 + 3_600_000)).toBeNull()
    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull()
  })

  it.each([
    ['not json', '{oops'],
    ['an array', '[]'],
    ['no token', JSON.stringify({ expiresAt: 9e15, account })],
    ['a non-numeric expiry', JSON.stringify({ token: 't', expiresAt: 'soon', account })],
    ['a bad account', JSON.stringify({ token: 't', expiresAt: 9e15, account: { username: 1 } })],
  ])('drops a malformed value (%s)', (_name, raw) => {
    sessionStorage.setItem(SESSION_KEY, raw)
    expect(loadSession()).toBeNull()
    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull()
  })

  it('clears the session', () => {
    saveSession({ access_token: 'tok', expires_in: 3600, account })
    clearSession()
    expect(loadSession()).toBeNull()
  })
})
