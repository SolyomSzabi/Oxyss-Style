import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { adminAccount, jsonResponse, renderStaff, signedIn, stubFetch } from '../../../test/staffTestUtils.jsx'
import Barbers from './Barbers.jsx'

const BARBERS = [
  { id: 'demo-2', name: 'Boss', image_url: null, active: true, sort_order: 0 },
  { id: 'demo-3', name: 'Zed', image_url: 'https://img.test/z.jpg', active: false, sort_order: 2 },
]

function mount(extra = {}) {
  signedIn(adminAccount)
  const fetchMock = stubFetch({
    'GET /auth/me': [200, adminAccount],
    'GET /staff/barbers': [200, BARBERS],
    'POST /staff/barbers': () => jsonResponse(201, {}),
    'PATCH /staff/barbers/': () => jsonResponse(200, {}),
    ...extra,
  })
  renderStaff(<Barbers />, { path: '/staff/admin/barbers' })
  return fetchMock
}
const calls = (m, method) => m.mock.calls.filter((c) => c[1]?.method === method)

beforeEach(() => sessionStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('Barbers (admin)', () => {
  it('lists active and inactive barbers', async () => {
    mount()
    expect(await screen.findByText('Zed', { selector: 'p' })).toBeInTheDocument()
    expect(screen.getByText(/demo-3 · Inactive/)).toBeInTheDocument()
  })

  it('creates a barber with a code, and rejects a bad code locally', async () => {
    const user = userEvent.setup()
    const fetchMock = mount()
    await screen.findByText('Zed', { selector: 'p' })
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await user.type(screen.getByLabelText('Name'), 'New One')
    await user.type(screen.getByLabelText('Code (id)'), 'Bad Code')
    await user.click(screen.getByRole('button', { name: 'Save stylist' }))
    expect(calls(fetchMock, 'POST')).toHaveLength(0)

    await user.clear(screen.getByLabelText('Code (id)'))
    await user.type(screen.getByLabelText('Code (id)'), 'new-one')
    await user.click(screen.getByRole('button', { name: 'Save stylist' }))
    await waitFor(() => expect(calls(fetchMock, 'POST')).toHaveLength(1))
    expect(JSON.parse(calls(fetchMock, 'POST')[0][1].body)).toEqual({ id: 'new-one', name: 'New One', sort_order: 0 })
  })

  it('rejects an http image address', async () => {
    const user = userEvent.setup()
    const fetchMock = mount()
    await screen.findByText('Zed', { selector: 'p' })
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await user.type(screen.getByLabelText('Name'), 'N')
    await user.type(screen.getByLabelText('Code (id)'), 'nn')
    await user.type(screen.getByLabelText('Photo address (https)'), 'http://insecure.test/a.jpg')
    await user.click(screen.getByRole('button', { name: 'Save stylist' }))
    expect(calls(fetchMock, 'POST')).toHaveLength(0)
  })

  it('patches only the changed fields', async () => {
    const user = userEvent.setup()
    const fetchMock = mount()
    await user.click(await screen.findByRole('button', { name: 'Edit Zed' }))
    await user.clear(screen.getByLabelText('Name'))
    await user.type(screen.getByLabelText('Name'), 'Zed Z')
    await user.click(screen.getByRole('button', { name: 'Save stylist' }))
    await waitFor(() => expect(calls(fetchMock, 'PATCH')).toHaveLength(1))
    expect(JSON.parse(calls(fetchMock, 'PATCH')[0][1].body)).toEqual({ name: 'Zed Z' })
  })

  it('sends nothing when nothing changed', async () => {
    const user = userEvent.setup()
    const fetchMock = mount()
    await user.click(await screen.findByRole('button', { name: 'Edit Zed' }))
    await user.click(screen.getByRole('button', { name: 'Save stylist' }))
    expect(await screen.findByText('Nothing was changed.')).toBeInTheDocument()
    expect(calls(fetchMock, 'PATCH')).toHaveLength(0)
  })

  it('does not allow deactivating the own barber, and explains why', async () => {
    const user = userEvent.setup()
    mount()
    await user.click(await screen.findByRole('button', { name: 'Edit Boss' }))
    expect(screen.getByLabelText('Active')).toBeDisabled()
    expect(screen.getByText(/lock yourself out/)).toBeInTheDocument()
  })

  it('says so when the code already exists', async () => {
    const user = userEvent.setup()
    mount({ 'POST /staff/barbers': () => jsonResponse(409, { detail: 'A barber with this id exists' }) })
    await screen.findByText('Zed', { selector: 'p' })
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await user.type(screen.getByLabelText('Name'), 'N')
    await user.type(screen.getByLabelText('Code (id)'), 'demo-2')
    await user.click(screen.getByRole('button', { name: 'Save stylist' }))
    expect(await screen.findByText('An item with this code already exists.')).toBeInTheDocument()
  })
})
