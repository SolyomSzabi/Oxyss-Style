import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { adminAccount, jsonResponse, renderStaff, signedIn, stubFetch } from '../../../test/staffTestUtils.jsx'
import Blocked from './Blocked.tsx'

const ENTRY = {
  id: '0123456789abcdef01234567',
  kind: 'phone',
  value: '+40741123456',
  note: 'Never came',
  created_at: '2026-12-01T10:00:00Z',
  created_by: 'root',
}

function mount(post: () => Response | Promise<Response> = () => jsonResponse(201, ENTRY)) {
  signedIn(adminAccount)
  const fetchMock = stubFetch({
    'GET /auth/me': [200, adminAccount],
    'GET /staff/blocked-contacts': [200, [ENTRY]],
    'POST /staff/blocked-contacts': post,
    'DELETE /staff/blocked-contacts/': () => new Response(null, { status: 204 }),
  })
  renderStaff(<Blocked />, { path: '/staff/admin/blocked' })
  return fetchMock
}
const calls = (m: ReturnType<typeof stubFetch>, method: string) =>
  m.mock.calls.filter((c: unknown[]) => (c[1] as RequestInit | undefined)?.method === method)

beforeEach(() => sessionStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('Blocked customers (admin)', () => {
  it('lists entries and blocks an email address', async () => {
    const user = userEvent.setup()
    const fetchMock = mount()
    expect(await screen.findByText('+40741123456', { selector: 'p' })).toBeInTheDocument()
    expect(screen.getByText('Never came')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Block by'), 'email')
    await user.type(screen.getByLabelText('Email address'), 'ion@example.com')
    await user.click(screen.getByRole('button', { name: 'Block' }))

    await waitFor(() => expect(calls(fetchMock, 'POST')).toHaveLength(1))
    expect(JSON.parse(String((calls(fetchMock, 'POST')[0]?.[1] as RequestInit).body))).toEqual({
      kind: 'email',
      value: 'ion@example.com',
      note: null,
    })
  })

  it('says so when the contact is already blocked', async () => {
    const user = userEvent.setup()
    mount(() => jsonResponse(409, { detail: 'Already blocked' }))
    await user.type(await screen.findByLabelText('Phone number'), '0741 123 456')
    await user.click(screen.getByRole('button', { name: 'Block' }))
    expect(await screen.findByText('This is already on the list.')).toBeInTheDocument()
  })

  it('unblocks after a second tap', async () => {
    const user = userEvent.setup()
    const fetchMock = mount()
    const button = await screen.findByRole('button', { name: /Unblock/ })
    await user.click(button)
    expect(calls(fetchMock, 'DELETE')).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: /Unblock|Tap again|Confirm/ }))
    await waitFor(() => expect(calls(fetchMock, 'DELETE')).toHaveLength(1))
    expect(String(calls(fetchMock, 'DELETE')[0]?.[0])).toContain(`/staff/blocked-contacts/${ENTRY.id}`)
  })
})
