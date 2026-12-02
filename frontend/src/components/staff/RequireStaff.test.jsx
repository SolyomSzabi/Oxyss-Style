import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import StaffLogin from '../../pages/staff/login/StaffLogin.jsx'
import { adminAccount, barberAccount, renderStaff, signedIn, stubFetch } from '../../test/staffTestUtils.jsx'
import RequireAdmin from './RequireAdmin.jsx'
import RequireStaff from './RequireStaff.jsx'

function App() {
  return (
    <Routes>
      <Route path="staff/login" element={<StaffLogin />} />
      <Route
        path="staff/secret"
        element={
          <RequireStaff>
            <p>secret page</p>
          </RequireStaff>
        }
      />
      <Route
        path="staff/admin"
        element={
          <RequireStaff>
            <RequireAdmin>
              <p>admin page</p>
            </RequireAdmin>
          </RequireStaff>
        }
      />
    </Routes>
  )
}

beforeEach(() => sessionStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('RequireStaff', () => {
  it('sends signed-out visitors to the login page', () => {
    stubFetch({})
    renderStaff(<App />, { path: '/staff/secret' })
    expect(screen.getByTestId('location')).toHaveTextContent('/staff/login')
    expect(screen.queryByText('secret page')).not.toBeInTheDocument()
  })

  it('shows the page once the stored session is confirmed', async () => {
    signedIn(barberAccount)
    stubFetch({ 'GET /auth/me': [200, barberAccount] })
    renderStaff(<App />, { path: '/staff/secret' })
    expect(await screen.findByText('secret page')).toBeInTheDocument()
  })

  it('returns to the page after sign-in', async () => {
    const user = userEvent.setup()
    stubFetch({
      'POST /auth/login': [200, { access_token: 'tok', expires_in: 3600, account: barberAccount }],
    })
    renderStaff(<App />, { path: '/staff/secret' })
    await user.type(screen.getByLabelText('Username'), 'demo')
    await user.type(screen.getByLabelText('Password'), 'pw')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('secret page')).toBeInTheDocument()
  })

  it('explains an ended session on the login page', async () => {
    signedIn(barberAccount)
    stubFetch({ 'GET /auth/me': [401, { detail: 'Not authenticated' }] })
    renderStaff(<App />, { path: '/staff/secret' })
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/staff/login'))
    expect(await screen.findByText('Your session ended, sign in again')).toBeInTheDocument()
  })
})

describe('RequireAdmin', () => {
  it('shows an inline admin-only panel to barbers', async () => {
    signedIn(barberAccount)
    stubFetch({ 'GET /auth/me': [200, barberAccount] })
    renderStaff(<App />, { path: '/staff/admin' })
    expect(await screen.findByText('Admin only')).toBeInTheDocument()
    expect(screen.queryByText('admin page')).not.toBeInTheDocument()
  })

  it('shows the page to admins', async () => {
    signedIn(adminAccount)
    stubFetch({ 'GET /auth/me': [200, adminAccount] })
    renderStaff(<App />, { path: '/staff/admin' })
    expect(await screen.findByText('admin page')).toBeInTheDocument()
  })
})
