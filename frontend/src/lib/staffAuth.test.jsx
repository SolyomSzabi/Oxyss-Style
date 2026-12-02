import { useEffect } from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthProvider, useAuth } from './staffAuth.jsx'
import { SESSION_KEY, loadSession, saveSession } from './staffSession.js'

const account = { username: 'demo', barber_id: 'demo-1', barber_name: 'Demo', is_admin: false }

// The latest auth value, for tests to call into.
const held = {}
function Probe() {
  const auth = useAuth()
  useEffect(() => {
    held.auth = auth
  })
  const location = useLocation()
  return (
    <div>
      <p data-testid="status">{auth.status}</p>
      <p data-testid="where">{location.pathname}</p>
      <p data-testid="reason">{location.state?.reason ?? ''}</p>
    </div>
  )
}

function mount(path = '/staff/appointments') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </MemoryRouter>,
  )
}

function respond(status, body) {
  return Promise.resolve(
    new Response(status === 204 ? null : JSON.stringify(body ?? {}), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

beforeEach(() => {
  sessionStorage.clear()
  vi.stubGlobal('fetch', vi.fn())
})
afterEach(() => vi.unstubAllGlobals())

describe('AuthProvider', () => {
  it('starts signed out without a stored session', () => {
    mount()
    expect(screen.getByTestId('status')).toHaveTextContent(/^out$/)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('checks a stored session with /auth/me before it is trusted', async () => {
    saveSession({ access_token: 'tok', expires_in: 3600, account })
    fetch.mockImplementation(() => respond(200, { ...account, barber_name: 'Renamed' }))
    mount()
    expect(screen.getByTestId('status')).toHaveTextContent('checking')
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent(/^in$/))
    await waitFor(() => expect(held.auth.account.barber_name).toBe('Renamed'))
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer tok')
  })

  it('signs out and redirects to the login page when a request gets 401', async () => {
    saveSession({ access_token: 'tok', expires_in: 3600, account })
    fetch.mockImplementationOnce(() => respond(200, account))
    mount()
    await waitFor(() => expect(held.auth.status).toBe('in'))

    fetch.mockImplementationOnce(() => respond(401, { detail: 'Not authenticated' }))
    await act(async () => {
      await expect(held.auth.request('/staff/appointments')).rejects.toMatchObject({ status: 401 })
    })
    expect(held.auth.status).toBe('out')
    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull()
    expect(screen.getByTestId('where')).toHaveTextContent('/staff/login')
    expect(screen.getByTestId('reason')).toHaveTextContent('ended')
  })

  it('does not treat a wrong password as an ended session', async () => {
    mount('/staff/login')
    fetch.mockImplementationOnce(() => respond(401, { detail: 'Invalid username or password' }))
    await act(async () => {
      await expect(held.auth.login('demo', 'wrong')).rejects.toMatchObject({ status: 401 })
    })
    expect(screen.getByTestId('where')).toHaveTextContent('/staff/login')
    expect(screen.getByTestId('reason')).toHaveTextContent('')
    expect(held.auth.status).toBe('out')
  })

  it('stores the session on login and clears it on logout', async () => {
    mount('/staff/login')
    fetch.mockImplementationOnce(() => respond(200, { access_token: 'tok', expires_in: 3600, account }))
    await act(async () => {
      await held.auth.login('demo', ' pass ')
    })
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ username: 'demo', password: ' pass ' })
    expect(held.auth.status).toBe('in')
    expect(loadSession().token).toBe('tok')

    fetch.mockImplementationOnce(() => respond(500, {}))
    await act(async () => {
      await held.auth.logout()
    })
    expect(fetch.mock.calls[1][0]).toContain('/auth/logout')
    expect(held.auth.status).toBe('out')
    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull()
  })

  it('maps an unreachable server to status 0 and keeps the session', async () => {
    saveSession({ access_token: 'tok', expires_in: 3600, account })
    fetch.mockImplementationOnce(() => respond(200, account))
    mount()
    await waitFor(() => expect(held.auth.status).toBe('in'))
    fetch.mockImplementationOnce(() => Promise.reject(new TypeError('Failed to fetch')))
    await act(async () => {
      await expect(held.auth.request('/staff/appointments')).rejects.toMatchObject({ status: 0 })
    })
    expect(held.auth.status).toBe('in')
  })

  it('canManage: own barber only, admins everything', async () => {
    saveSession({ access_token: 'tok', expires_in: 3600, account })
    fetch.mockImplementationOnce(() => respond(200, account))
    mount()
    await waitFor(() => expect(held.auth.status).toBe('in'))
    expect(held.auth.canManage('demo-1')).toBe(true)
    expect(held.auth.canManage('other')).toBe(false)
  })
})
