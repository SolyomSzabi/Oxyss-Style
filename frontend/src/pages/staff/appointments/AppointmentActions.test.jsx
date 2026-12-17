import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { appointment, BARBERS, SERVICES } from '../../../test/appointmentFixtures.js'
import { adminAccount, barberAccount, jsonResponse, renderStaff, signedIn, stubFetch } from '../../../test/staffTestUtils.jsx'
import Appointments from './Appointments.jsx'

// The shop-local "now" for these tests: 2026-12-02 10:00 in Bucharest (UTC+2).
const NOW = new Date('2026-12-02T08:00:00Z')

function mount(items, patch = (url, options) => jsonResponse(200, { ...items[0], ...JSON.parse(options.body) }), account = barberAccount) {
  signedIn(account)
  const state = { items }
  const fetchMock = stubFetch({
    'GET /auth/me': [200, account],
    'GET /barbers': [200, BARBERS],
    'GET /services': [200, SERVICES],
    'GET /staff/breaks': [200, []],
    'GET /staff/blocks': [200, []],
    'GET /staff/appointments?': () => [200, state.items],
    'PATCH /staff/appointments/': patch,
    'POST /staff/blocked-contacts': () => jsonResponse(201, {}),
  })
  renderStaff(
    <Routes>
      <Route path="staff/appointments" element={<Appointments />} />
    </Routes>,
    { path: '/staff/appointments?date=2026-12-02' },
  )
  return { fetchMock, state }
}

/** Taps the booking block to open its sheet, where the actions are. */
const openSheet = async (user) => user.click(await screen.findByRole('button', { name: /Ana Test/ }))

const patches = (fetchMock) => fetchMock.mock.calls.filter((c) => c[1]?.method === 'PATCH')

beforeEach(() => {
  sessionStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('AppointmentActions', () => {
  it('confirms a pending appointment and shows the answer from the server', async () => {
    const user = userEvent.setup()
    const { fetchMock } = mount([appointment({ status: 'pending', time: '15:00', end_time: '15:30' })])
    await openSheet(user)
    await user.click(await screen.findByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull())
    expect(patches(fetchMock)).toHaveLength(1)
    expect(JSON.parse(patches(fetchMock)[0][1].body)).toEqual({ status: 'confirmed' })
    expect(screen.getAllByText('Confirmed').length).toBeGreaterThan(0)
  })

  it('needs a second tap to cancel', async () => {
    const user = userEvent.setup()
    const { fetchMock } = mount([appointment({ time: '15:00', end_time: '15:30' })])
    await openSheet(user)
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(patches(fetchMock)).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Tap again to confirm' }))
    await waitFor(() => expect(patches(fetchMock)).toHaveLength(1))
    expect(JSON.parse(patches(fetchMock)[0][1].body)).toEqual({ status: 'cancelled' })
  })

  it('offers complete and no-show only once the appointment has started', async () => {
    const user = userEvent.setup()
    mount([appointment({ time: '15:00', end_time: '15:30' })])
    await openSheet(user)
    await screen.findByRole('button', { name: 'Cancel' })
    expect(screen.queryByRole('button', { name: 'Complete' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'No-show' })).toBeNull()
  })

  it('offers complete and no-show for a started appointment', async () => {
    const user = userEvent.setup()
    const { fetchMock } = mount([appointment({ time: '09:30', end_time: '10:00' })])
    await openSheet(user)
    await user.click(await screen.findByRole('button', { name: 'No-show' }))
    expect(screen.getByRole('button', { name: 'Complete' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tap again to confirm' }))
    await waitFor(() => expect(patches(fetchMock)).toHaveLength(1))
    expect(JSON.parse(patches(fetchMock)[0][1].body)).toEqual({ status: 'no_show' })
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Complete' })).toBeNull())
  })

  it('shortens to a chosen duration (15 up to current minus 5)', async () => {
    const user = userEvent.setup()
    const { fetchMock } = mount([appointment({ time: '15:00', end_time: '15:30', duration_minutes: 30 })])
    await openSheet(user)
    const select = await screen.findByRole('combobox', { name: 'Shorten to' })
    expect(within(select).getAllByRole('option').map((o) => o.value)).toEqual(['', '15', '20', '25'])
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled()

    await user.selectOptions(select, '20')
    await user.click(screen.getByRole('button', { name: 'Apply' }))
    await waitFor(() => expect(patches(fetchMock)).toHaveLength(1))
    expect(JSON.parse(patches(fetchMock)[0][1].body)).toEqual({ duration_minutes: 20 })
  })

  it('shows no actions for a colleague\'s appointment', async () => {
    mount([appointment({ barber_id: 'demo-2', barber_name: 'Boss', time: '15:00', end_time: '15:30' })])
    await screen.findByText('Ana Test')
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull()
    expect(screen.queryByRole('group', { name: /Actions/ })).toBeNull()
  })

  it('maps 409 to a localized message and reloads the list', async () => {
    const user = userEvent.setup()
    const { fetchMock } = mount(
      [appointment({ status: 'pending', time: '15:00', end_time: '15:30' })],
      () => jsonResponse(409, { detail: 'confirmed -> confirmed is not allowed' }),
    )
    await openSheet(user)
    await user.click(await screen.findByRole('button', { name: 'Confirm' }))

    expect(await screen.findByText(/Something changed in the meantime/)).toBeInTheDocument()
    expect(screen.queryByText(/not allowed/)).toBeNull()
    await waitFor(() => {
      const lists = fetchMock.mock.calls.filter((c) => String(c[0]).includes('/staff/appointments?'))
      expect(lists.length).toBeGreaterThanOrEqual(2)
    })
  })

  it('offers admins to block the customer right after the first no-show', async () => {
    const user = userEvent.setup()
    const item = appointment({ time: '09:30', end_time: '10:00', no_shows: 0, blocked: false })
    const { fetchMock, state } = mount(
      [item],
      () => jsonResponse(200, { ...item, status: 'no_show', no_shows: 1 }),
      adminAccount,
    )
    await openSheet(user)
    expect(screen.queryByRole('button', { name: 'Block customer' })).toBeNull()
    await user.click(await screen.findByRole('button', { name: 'No-show' }))
    await user.click(screen.getByRole('button', { name: 'Tap again to confirm' }))

    await user.click(await screen.findByRole('button', { name: 'Block customer' }))
    state.items = [{ ...item, status: 'no_show', no_shows: 1, blocked: true }]
    await user.click(screen.getByRole('button', { name: 'Tap again to confirm' }))

    expect(await screen.findByText('Blocked, cannot book online.')).toBeInTheDocument()
    const posts = fetchMock.mock.calls.filter((c) => c[1]?.method === 'POST').map((c) => JSON.parse(c[1].body))
    expect(posts.map(({ kind, value }) => [kind, value])).toEqual([
      ['phone', '+40700000102'],
      ['email', 'ana@example.com'],
    ])
    expect(screen.queryByRole('button', { name: 'Block customer' })).toBeNull()
  })

  it('takes a mistaken no-show back, and still says when the customer is blocked', async () => {
    const user = userEvent.setup()
    const item = appointment({ time: '09:30', end_time: '10:00', status: 'no_show', no_shows: 1, blocked: true })
    const { fetchMock } = mount([item], () => jsonResponse(200, { ...item, status: 'completed', no_shows: 0 }))
    await openSheet(user)
    await user.click(await screen.findByRole('button', { name: 'They did come' }))
    await user.click(screen.getByRole('button', { name: 'Tap again to confirm' }))

    await waitFor(() => expect(screen.queryByText(/No-shows of this customer/)).toBeNull())
    expect(JSON.parse(patches(fetchMock)[0][1].body)).toEqual({ status: 'completed' })
    expect(screen.getByText('Blocked, cannot book online.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'No-show' })).toBeInTheDocument()
  })

  it('warns every barber about earlier no-shows, but only admins can block', async () => {
    const user = userEvent.setup()
    mount([appointment({ time: '15:00', end_time: '15:30', no_shows: 1, blocked: false })])
    await openSheet(user)
    expect(await screen.findByText('No-shows of this customer so far: 1.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Block customer' })).toBeNull()
  })
})
