import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { adminAccount, jsonResponse, renderStaff, signedIn, stubFetch } from '../../../test/staffTestUtils.jsx'
import Services from './Services.jsx'

const SERVICES = [
  {
    id: 'cut',
    name: { ro: 'Tuns', hu: 'Hajvágás', en: 'Haircut' },
    description: null,
    category: 'men',
    duration_minutes: 30,
    base_price: 60,
    after_hours_price: null,
    sort_order: 0,
    active: true,
  },
]

function mount() {
  signedIn(adminAccount)
  const fetchMock = stubFetch({
    'GET /auth/me': [200, adminAccount],
    'GET /staff/services': [200, SERVICES],
    'POST /staff/services': () => jsonResponse(201, {}),
    'PATCH /staff/services/': () => jsonResponse(200, {}),
  })
  renderStaff(<Services />, { path: '/staff/admin/services' })
  return fetchMock
}
const calls = (m, method) => m.mock.calls.filter((c) => c[1]?.method === method)

beforeEach(() => sessionStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('Services (admin)', () => {
  it('patches only the changed fields (price and deactivation)', async () => {
    const user = userEvent.setup()
    const fetchMock = mount()
    await user.click(await screen.findByRole('button', { name: 'Edit Haircut' }))
    await user.clear(screen.getByLabelText('Base price (RON)'))
    await user.type(screen.getByLabelText('Base price (RON)'), '65')
    await user.click(screen.getByLabelText('Active'))
    await user.click(screen.getByRole('button', { name: 'Save service' }))
    await waitFor(() => expect(calls(fetchMock, 'PATCH')).toHaveLength(1))
    expect(JSON.parse(calls(fetchMock, 'PATCH')[0][1].body)).toEqual({ base_price: 65, active: false })
  })

  it('creates a service with names in all languages', async () => {
    const user = userEvent.setup()
    const fetchMock = mount()
    await screen.findByRole('button', { name: 'Edit Haircut' })
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await user.type(screen.getByLabelText('Code (id)'), 'wash')
    await user.type(screen.getByLabelText('Name (RO)'), 'Spălat')
    await user.type(screen.getByLabelText('Name (HU)'), 'Mosás')
    await user.type(screen.getByLabelText('Name (EN)'), 'Wash')
    await user.clear(screen.getByLabelText('Base price (RON)'))
    await user.type(screen.getByLabelText('Base price (RON)'), '20')
    await user.click(screen.getByRole('button', { name: 'Save service' }))
    await waitFor(() => expect(calls(fetchMock, 'POST')).toHaveLength(1))
    expect(JSON.parse(calls(fetchMock, 'POST')[0][1].body)).toEqual({
      id: 'wash',
      name: { ro: 'Spălat', hu: 'Mosás', en: 'Wash' },
      category: 'men',
      duration_minutes: 30,
      base_price: 20,
      sort_order: 0,
    })
  })

  it('requires the description in all languages or none', async () => {
    const user = userEvent.setup()
    const fetchMock = mount()
    await user.click(await screen.findByRole('button', { name: 'Edit Haircut' }))
    await user.type(screen.getByLabelText('Description (RO, optional)'), 'Doar în română')
    await user.click(screen.getByRole('button', { name: 'Save service' }))
    expect(await screen.findByText(/all three languages/)).toBeInTheDocument()
    expect(calls(fetchMock, 'PATCH')).toHaveLength(0)
  })

  it('rejects a duration off the 5-minute grid', async () => {
    const user = userEvent.setup()
    const fetchMock = mount()
    await user.click(await screen.findByRole('button', { name: 'Edit Haircut' }))
    await user.clear(screen.getByLabelText('Duration (minutes, in steps of 5)'))
    await user.type(screen.getByLabelText('Duration (minutes, in steps of 5)'), '33')
    await user.click(screen.getByRole('button', { name: 'Save service' }))
    expect(await screen.findByText(/Check the duration/)).toBeInTheDocument()
    expect(calls(fetchMock, 'PATCH')).toHaveLength(0)
  })
})
