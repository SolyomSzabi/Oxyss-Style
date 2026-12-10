import { render } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { vi } from 'vitest'

import { AuthProvider } from '../lib/staffAuth.tsx'
import { saveSession } from '../lib/staffSession.ts'
import './staffI18n.js'

export const barberAccount = { username: 'demo', barber_id: 'demo-1', barber_name: 'Demo', is_admin: false }
export const adminAccount = { username: 'boss', barber_id: 'demo-2', barber_name: 'Boss', is_admin: true }

/** A fetch Response with a JSON body. */
export function jsonResponse(status, body) {
  return Promise.resolve(
    new Response(status === 204 ? null : JSON.stringify(body ?? {}), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

/** Stores a session for `account`. */
export function signedIn(account = barberAccount) {
  saveSession({ access_token: 'tok', expires_in: 3600, account })
  return account
}

export function LocationProbe() {
  const location = useLocation()
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>
}

/** Renders `ui` under the router and auth provider. */
export function renderStaff(ui, { path = '/staff', state } = {}) {
  const [pathname, search = ''] = path.split('?')
  const entry = state ? { pathname, search: search && `?${search}`, state } : path
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <AuthProvider>
        <LocationProbe />
        {ui}
      </AuthProvider>
    </MemoryRouter>,
  )
}

/** fetch stub: `routes` maps "METHOD /path" prefixes to a handler or a [status, body] pair. */
export function stubFetch(routes) {
  const mock = vi.fn((url, options = {}) => {
    const path = String(url).replace(/^https?:\/\/[^/]+\/api/, '')
    const key = `${options.method ?? 'GET'} ${path}`
    const match = Object.keys(routes).find((prefix) => key.startsWith(prefix))
    if (!match) return jsonResponse(404, { detail: `unstubbed ${key}` })
    const handler = routes[match]
    const result = typeof handler === 'function' ? handler(url, options) : handler
    return Array.isArray(result) ? jsonResponse(result[0], result[1]) : result
  })
  vi.stubGlobal('fetch', mock)
  return mock
}
