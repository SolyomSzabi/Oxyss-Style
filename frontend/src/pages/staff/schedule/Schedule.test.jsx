import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BARBERS } from '../../../test/appointmentFixtures.js'
import { adminAccount, barberAccount, jsonResponse, renderStaff, signedIn, stubFetch } from '../../../test/staffTestUtils.jsx'
import Schedule from './Schedule.jsx'

const SERVICES = [{ id: 'cut', name: { ro: 'Tuns', hu: 'Hajvágás', en: 'Haircut' }, category: 'men', price: 60, duration_minutes: 30 }]
const BREAKS = [
  { id: 'b1', barber_id: 'demo-1', date: '2026-12-03', start_time: '13:00', end_time: '14:00', title: 'My lunch' },
  { id: 'b2', barber_id: 'demo-2', date: '2026-12-03', start_time: '12:00', end_time: '12:30', title: 'Boss errand' },
]
const BLOCKS = [
  { id: 'k1', start_date: '2026-12-24', end_date: '2026-12-26', barber_id: null, service_id: null, category: null, reason: 'Holiday' },
  { id: 'k2', start_date: '2026-12-10', end_date: '2026-12-12', barber_id: 'demo-1', service_id: null, category: null, reason: null },
  { id: 'k3', start_date: '2026-12-15', end_date: '2026-12-15', barber_id: null, service_id: 'cut', category: null, reason: null },
]

function mount(account, extra = {}) {
  signedIn(account)
  const fetchMock = stubFetch({
    'GET /auth/me': [200, account],
    'GET /barbers': [200, BARBERS],
    'GET /services': [200, SERVICES],
    'GET /staff/breaks': (url) => [200, String(url).includes('barber_id=') ? BREAKS.slice(0, 1) : BREAKS],
    'GET /staff/blocks': [200, BLOCKS],
    'POST /staff/breaks': () => jsonResponse(201, {}),
    'POST /staff/blocks': () => jsonResponse(201, {}),
    'DELETE /staff/': () => jsonResponse(204),
    ...extra,
  })
  renderStaff(<Schedule />, { path: '/staff/schedule' })
  return fetchMock
}

const callsTo = (fetchMock, method, part) =>
  fetchMock.mock.calls.filter((c) => (c[1]?.method ?? 'GET') === method && String(c[0]).includes(part))

beforeEach(() => {
  sessionStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-02T08:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Schedule: breaks', () => {
  it('shows only my breaks until "everyone" is switched on', async () => {
    const user = userEvent.setup()
    const fetchMock = mount(barberAccount)
    expect(await screen.findByText('My lunch', { selector: 'p' })).toBeInTheDocument()
    expect(callsTo(fetchMock, 'GET', '/staff/breaks')[0][0]).toContain('barber_id=demo-1')
    expect(screen.queryByText('Boss errand')).toBeNull()

    await user.click(screen.getByLabelText("Show everyone's breaks"))
    expect(await screen.findByText(/Boss errand/, { selector: 'p' })).toBeInTheDocument()
    // No delete button on a colleague's break.
    const colleague = screen.getByText(/Boss errand/, { selector: 'p' }).closest('li')
    expect(within(colleague).queryByRole('button')).toBeNull()
    const mine = screen.getByText('My lunch', { selector: 'p' }).closest('li')
    expect(within(mine).getByRole('button', { name: /Delete/ })).toBeInTheDocument()
  })

  it('adds a break and reloads the list', async () => {
    const user = userEvent.setup()
    const fetchMock = mount(barberAccount)
    await screen.findByText('My lunch', { selector: 'p' })
    const before = callsTo(fetchMock, 'GET', '/staff/breaks').length
    await user.click(screen.getByRole('button', { name: 'Add break' }))

    await waitFor(() => expect(callsTo(fetchMock, 'POST', '/staff/breaks')).toHaveLength(1))
    expect(JSON.parse(callsTo(fetchMock, 'POST', '/staff/breaks')[0][1].body)).toEqual({
      barber_id: 'demo-1',
      date: '2026-12-02',
      start_time: '13:00',
      end_time: '14:00',
      title: 'Break',
    })
    await waitFor(() => expect(callsTo(fetchMock, 'GET', '/staff/breaks').length).toBeGreaterThan(before))
  })

  it('deletes with a second tap', async () => {
    const user = userEvent.setup()
    const fetchMock = mount(barberAccount)
    await screen.findByText('My lunch', { selector: 'p' })
    await user.click(screen.getByRole('button', { name: 'Delete My lunch' }))
    expect(callsTo(fetchMock, 'DELETE', '/staff/breaks')).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Tap again to confirm' }))
    await waitFor(() => expect(callsTo(fetchMock, 'DELETE', '/staff/breaks/b1')).toHaveLength(1))
  })

  it('rejects an end time before the start without calling the API', async () => {
    const user = userEvent.setup()
    const fetchMock = mount(barberAccount)
    await screen.findByText('My lunch', { selector: 'p' })
    await user.clear(screen.getByLabelText('To'))
    await user.type(screen.getByLabelText('To'), '12:00')
    await user.click(screen.getByRole('button', { name: 'Add break' }))
    expect(await screen.findByText('The end time must be after the start time.')).toBeInTheDocument()
    expect(callsTo(fetchMock, 'POST', '/staff/breaks')).toHaveLength(0)
  })
})

describe('Schedule: blocks', () => {
  it('lets a barber delete only blocks of their own barber', async () => {
    mount(barberAccount)
    await screen.findByText('Holiday')
    const shopWide = screen.getByText('Holiday').closest('li')
    const own = screen.getAllByText('Demo').map((el) => el.closest('li')).find(Boolean)
    expect(within(shopWide).queryByRole('button')).toBeNull()
    expect(within(own).getByRole('button', { name: /Delete/ })).toBeInTheDocument()
  })

  it('a barber books themselves away, without any shop-wide option', async () => {
    const user = userEvent.setup()
    const fetchMock = mount(barberAccount)
    await screen.findByText('Holiday')
    expect(screen.queryByLabelText('Applies to')).toBeNull()
    await user.type(screen.getByLabelText('Reason (optional)'), 'Dentist')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(callsTo(fetchMock, 'POST', '/staff/blocks')).toHaveLength(1))
    expect(JSON.parse(callsTo(fetchMock, 'POST', '/staff/blocks')[0][1].body)).toEqual({
      start_date: '2026-12-02',
      end_date: '2026-12-02',
      reason: 'Dentist',
      barber_id: 'demo-1',
    })
  })

  it('an admin can close the whole shop for a category', async () => {
    const user = userEvent.setup()
    const fetchMock = mount(adminAccount)
    await screen.findByText('Holiday')
    await user.selectOptions(screen.getByLabelText('Applies to'), 'shop')
    await user.selectOptions(screen.getByLabelText('Which services'), 'category')
    await user.selectOptions(screen.getByLabelText('Category'), 'women')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(callsTo(fetchMock, 'POST', '/staff/blocks')).toHaveLength(1))
    const body = JSON.parse(callsTo(fetchMock, 'POST', '/staff/blocks')[0][1].body)
    expect(body).toMatchObject({ category: 'women', reason: null })
    expect(body).not.toHaveProperty('barber_id')
    // An admin may delete the shop-wide block.
    const shopWide = screen.getByText('Holiday').closest('li')
    expect(within(shopWide).getByRole('button', { name: /Delete/ })).toBeInTheDocument()
  })

  it('shows a localized message when the server says forbidden', async () => {
    const user = userEvent.setup()
    mount(barberAccount, { 'POST /staff/blocks': () => jsonResponse(403, { detail: 'Only an admin can block the whole shop' }) })
    await screen.findByText('Holiday')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('You are not allowed to do this.')).toBeInTheDocument()
    expect(screen.queryByText(/Only an admin/)).toBeNull()
  })
})
