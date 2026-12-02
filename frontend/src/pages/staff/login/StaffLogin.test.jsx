import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { renderStaff, stubFetch } from '../../../test/staffTestUtils.jsx'
import StaffLogin from './StaffLogin.jsx'

beforeEach(() => sessionStorage.clear())
afterEach(() => vi.unstubAllGlobals())

async function submit(user, password = 'pw') {
  await user.type(screen.getByLabelText('Username'), 'demo')
  await user.type(screen.getByLabelText('Password'), password)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
}

describe('StaffLogin', () => {
  it('shows the fixed too-many-attempts text on 429 (slowapi body has no detail)', async () => {
    const user = userEvent.setup()
    stubFetch({ 'POST /auth/login': [429, { error: '5 per 1 minute' }] })
    renderStaff(<StaffLogin />, { path: '/staff/login' })
    await submit(user)
    expect(await screen.findByText('Too many attempts, try again in 15 minutes')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled()
  })

  it('shows wrong username or password on 401 and stays on the form', async () => {
    const user = userEvent.setup()
    stubFetch({ 'POST /auth/login': [401, { detail: 'Invalid username or password' }] })
    renderStaff(<StaffLogin />, { path: '/staff/login' })
    await submit(user)
    expect(await screen.findByText('Wrong username or password')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/staff/login')
  })

  it('sends the password untrimmed, from a POST form', async () => {
    const user = userEvent.setup()
    const fetchMock = stubFetch({ 'POST /auth/login': [401, {}] })
    renderStaff(<StaffLogin />, { path: '/staff/login' })
    await submit(user, ' pw ')
    await screen.findByText('Wrong username or password')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).password).toBe(' pw ')
    expect(document.querySelector('form')).toHaveAttribute('method', 'post')
  })
})
