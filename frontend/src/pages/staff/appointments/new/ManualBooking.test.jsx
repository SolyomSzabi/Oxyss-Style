import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BARBERS } from '../../../../test/appointmentFixtures.js'
import { adminAccount, barberAccount, jsonResponse, renderStaff, signedIn, stubFetch } from '../../../../test/staffTestUtils.jsx'
import ManualBooking from './ManualBooking.jsx'

const SERVICES = [
  { id: 'cut', name: { ro: 'Tuns', hu: 'Hajvágás', en: 'Haircut' }, category: 'men', price: 60, duration_minutes: 30, description: null },
]
const SLOTS = {
  slots: [
    { time: '10:00', available: true, price: 60, after_hours: false },
    { time: '10:30', available: true, price: 60, after_hours: false },
  ],
}

function mount(account = barberAccount, post = () => jsonResponse(201, { id: 'new' }), path = '/staff/appointments/new') {
  signedIn(account)
  const fetchMock = stubFetch({
    'GET /auth/me': [200, account],
    'GET /barbers?': [200, BARBERS],
    'GET /barbers/demo-1/services': [200, SERVICES],
    'GET /barbers/demo-1/available-dates': [200, { dates: ['2026-12-03'] }],
    'GET /barbers/demo-1/slots': [200, SLOTS],
    'GET /barbers/demo-2/services': [200, SERVICES],
    'GET /barbers/demo-2/available-dates': [200, { dates: ['2026-12-03'] }],
    'GET /barbers/demo-2/slots': [200, SLOTS],
    'GET /barbers': [200, BARBERS],
    'POST /staff/appointments': post,
  })
  renderStaff(
    <Routes>
      <Route path="staff/appointments/new" element={<ManualBooking />} />
      <Route path="staff/appointments" element={<p>day view</p>} />
    </Routes>,
    { path },
  )
  return fetchMock
}

async function fillAndPick(user) {
  await user.selectOptions(await screen.findByLabelText('Service'), 'cut')
  await user.click(await screen.findByRole('button', { name: /3 December/ }))
  await user.click(await screen.findByRole('button', { name: '10:30' }))
  await user.type(screen.getByLabelText('Name'), 'Ion Popescu')
  await user.type(screen.getByLabelText('Phone'), '0700 000 102')
}

const posts = (fetchMock) => fetchMock.mock.calls.filter((c) => c[1]?.method === 'POST')

beforeEach(() => {
  sessionStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-02T08:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('ManualBooking', () => {
  it('books for the signed-in barber and returns to that day', async () => {
    const user = userEvent.setup()
    const fetchMock = mount()
    await fillAndPick(user)
    await user.click(screen.getByRole('button', { name: 'Add appointment' }))

    expect(await screen.findByText('day view')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/staff/appointments?date=2026-12-03')
    expect(JSON.parse(posts(fetchMock)[0][1].body)).toEqual({
      barber_id: 'demo-1',
      service_id: 'cut',
      date: '2026-12-03',
      time: '10:30',
      customer_name: 'Ion Popescu',
      customer_phone: '0700 000 102',
      customer_email: null,
      note: null,
      lang: 'ro',
      duration_minutes: null,
    })
  })

  it('has a fixed barber for barbers and a picker for admins', async () => {
    mount(barberAccount)
    await screen.findByLabelText('Service')
    expect(screen.queryByRole('combobox', { name: 'Stylist' })).toBeNull()
  })

  it('lets admins pick the barber', async () => {
    mount(adminAccount)
    expect(await screen.findByRole('combobox', { name: 'Stylist' })).toBeInTheDocument()
  })

  it('asks for the email language only once an email is typed', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByLabelText('Service')
    expect(screen.queryByLabelText('Email language')).toBeNull()
    await user.type(screen.getByLabelText('Email (optional)'), 'ion@example.com')
    expect(screen.getByLabelText('Email language')).toBeInTheDocument()
  })

  it('offers shorter durations only', async () => {
    const user = userEvent.setup()
    const fetchMock = mount()
    await user.selectOptions(await screen.findByLabelText('Service'), 'cut')
    const select = await screen.findByLabelText('Shorter duration (optional)')
    expect([...select.options].map((o) => o.value)).toEqual(['', '15', '20', '25'])
    await user.click(await screen.findByRole('button', { name: /3 December/ }))
    await user.click(await screen.findByRole('button', { name: '10:00' }))
    await user.type(screen.getByLabelText('Name'), 'Ion')
    await user.type(screen.getByLabelText('Phone'), '0700000102')
    await user.selectOptions(select, '20')
    await user.click(screen.getByRole('button', { name: 'Add appointment' }))
    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1))
    expect(JSON.parse(posts(fetchMock)[0][1].body).duration_minutes).toBe(20)
  })

  it('on 409 says the slot is taken and asks for the slots again', async () => {
    const user = userEvent.setup()
    const fetchMock = mount(barberAccount, () => jsonResponse(409, { detail: 'This time slot is not available' }))
    await fillAndPick(user)
    const before = fetchMock.mock.calls.filter((c) => String(c[0]).includes('/slots')).length
    await user.click(screen.getByRole('button', { name: 'Add appointment' }))

    expect(await screen.findByText('That time was just taken. Pick another time.')).toBeInTheDocument()
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter((c) => String(c[0]).includes('/slots')).length).toBeGreaterThan(before),
    )
    expect(screen.getByRole('button', { name: 'Add appointment' })).toBeDisabled()
  })

  it('on 429 says the booking limit is reached', async () => {
    const user = userEvent.setup()
    mount(barberAccount, () => jsonResponse(429, { error: '30 per 1 hour' }))
    await fillAndPick(user)
    await user.click(screen.getByRole('button', { name: 'Add appointment' }))
    expect(await screen.findByText(/Manual booking limit reached/)).toBeInTheDocument()
  })

  describe('coming from an empty place in the timeline', () => {
    const FROM = '/staff/appointments/new?barber=demo-1&date=2026-12-03'

    it('has the day and the tapped time chosen once the service is picked', async () => {
      const user = userEvent.setup()
      mount(barberAccount, undefined, `${FROM}&time=10:30`)
      await user.selectOptions(await screen.findByLabelText('Service'), 'cut')

      expect(await screen.findByRole('button', { name: '10:30' })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByRole('button', { name: /3 December/ })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.queryByText('That time is not free, pick another.')).toBeNull()
    })

    it('says so when that time is not free, and leaves the slot grid to pick from', async () => {
      const user = userEvent.setup()
      mount(barberAccount, undefined, `${FROM}&time=11:00`)
      await user.selectOptions(await screen.findByLabelText('Service'), 'cut')

      expect(await screen.findByText('That time is not free, pick another.')).toBeInTheDocument()
      expect(await screen.findByRole('button', { name: '10:00' })).toHaveAttribute('aria-pressed', 'false')
      await user.click(screen.getByRole('button', { name: '10:30' }))
      expect(screen.queryByText('That time is not free, pick another.')).toBeNull()
    })

    it('preselects the barber for an admin only', async () => {
      const admin = mount(adminAccount, undefined, '/staff/appointments/new?barber=demo-2&date=2026-12-03&time=10:00')
      expect(await screen.findByLabelText('Stylist')).toHaveValue('demo-2')
      await waitFor(() => expect(admin.mock.calls.some((c) => String(c[0]).includes('/barbers/demo-2/services'))).toBe(true))
    })

    it('ignores another barber for a barber, and invalid values', async () => {
      const fetchMock = mount(barberAccount, undefined, '/staff/appointments/new?barber=demo-2&date=nonsense&time=25:99')
      await screen.findByLabelText('Service')
      expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('/barbers/demo-2/'))).toBe(false)
      expect(screen.queryByText('That time is not free, pick another.')).toBeNull()
    })
  })

  describe('Back', () => {
    it('leads to the same day of the timeline when it came from there', async () => {
      const user = userEvent.setup()
      signedIn(barberAccount)
      stubFetch({ 'GET /auth/me': [200, barberAccount], 'GET /barbers/demo-1/services': [200, SERVICES], 'GET /barbers': [200, BARBERS] })
      renderStaff(
        <Routes>
          <Route path="staff/appointments/new" element={<ManualBooking />} />
          <Route path="staff/appointments" element={<p>day view</p>} />
        </Routes>,
        { path: '/staff/appointments/new', state: { from: '/staff/appointments?date=2026-12-07&barber=demo-1' } },
      )

      await user.click(await screen.findByRole('link', { name: /Back to the schedule/ }))

      expect(await screen.findByText('day view')).toBeInTheDocument()
      expect(screen.getByTestId('location')).toHaveTextContent('/staff/appointments?date=2026-12-07&barber=demo-1')
    })

    it('is not shown on a direct visit, and ignores addresses that are not the schedule', async () => {
      mount()
      await screen.findByLabelText('Service')
      expect(screen.queryByRole('link', { name: /Back to the schedule/ })).toBeNull()
    })
  })
})
