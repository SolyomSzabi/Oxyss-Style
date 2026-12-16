import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { appointment, BARBERS, SERVICES } from '../../../test/appointmentFixtures.js'
import { barberAccount, renderStaff, signedIn, stubFetch } from '../../../test/staffTestUtils.jsx'
import Appointments from './Appointments.jsx'

function mount(items, path = '/staff/appointments?date=2026-12-02') {
  signedIn(barberAccount)
  const fetchMock = stubFetch({
    'GET /auth/me': [200, barberAccount],
    'GET /barbers': [200, BARBERS],
    'GET /services': [200, SERVICES],
    'GET /staff/breaks': [200, []],
    'GET /staff/blocks': [200, []],
    'GET /staff/appointments': () => [200, items],
  })
  renderStaff(
    <Routes>
      <Route path="staff/appointments" element={<Appointments />} />
    </Routes>,
    { path },
  )
  return fetchMock
}

beforeEach(() => sessionStorage.clear())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Appointments (day view)', () => {
  it('shows the day as blocks and opens the details with contact links when tapped', async () => {
    const user = userEvent.setup()
    mount([appointment({ note: 'Please\nuse the clipper' })])

    const block = await screen.findByRole('button', { name: /^10:00–10:30, Ana Test, Haircut, Men, Confirmed/ })
    expect(within(block).getByText('10:00')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '+40700000102' })).toBeNull()

    await user.click(block)

    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByRole('link', { name: '+40700000102' })).toHaveAttribute('href', 'tel:+40700000102')
    expect(within(sheet).getByRole('link', { name: 'ana@example.com' })).toHaveAttribute('href', 'mailto:ana@example.com')
    expect(within(sheet).getByText(/use the clipper/)).toHaveClass('whitespace-pre-line')
  })

  it('asks the API for the day and for all barbers by default', async () => {
    const fetchMock = mount([])
    await screen.findByText('No appointments on this day.')
    const url = fetchMock.mock.calls.map((c) => String(c[0])).find((u) => u.includes('/staff/appointments'))
    expect(url).toContain('from=2026-12-02&to=2026-12-02')
    expect(url).not.toContain('barber_id')
  })

  it('renders customer text as text, never as markup', async () => {
    const user = userEvent.setup()
    mount([appointment({ customer_name: '<img src=x onerror=alert(1)>', note: '<b>bold</b>' })])
    await user.click(await screen.findByRole('button', { name: /<img src=x onerror=alert\(1\)>/ }))
    expect(await screen.findAllByText('<img src=x onerror=alert(1)>')).not.toHaveLength(0)
    expect(await screen.findByText('<b>bold</b>', { exact: false })).toBeInTheDocument()
    expect(document.querySelector('img')).toBeNull()
    expect(document.querySelector('b')).toBeNull()
  })

  it('shows a dash instead of links for anonymized appointments', async () => {
    const user = userEvent.setup()
    mount([appointment({ customer_name: '', customer_phone: null, customer_email: null })])
    await user.click(await screen.findByRole('button', { name: /^10:00–10:30/ }))
    expect(await screen.findByText('Customer details were erased')).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('hides cancelled appointments until asked', async () => {
    const user = userEvent.setup()
    mount([appointment(), appointment({ id: 'a2', time: '11:00', end_time: '11:30', customer_name: 'Bela Cancelled', status: 'cancelled' })])
    await screen.findByRole('button', { name: /Ana Test/ })
    expect(screen.queryByRole('button', { name: /Bela Cancelled/ })).toBeNull()
    await user.click(screen.getByLabelText('Show cancelled ones too'))
    expect(await screen.findByRole('button', { name: /Bela Cancelled/ })).toBeInTheDocument()
  })

  it('keeps the day controls compact: one chip row with the cancelled toggle in it', async () => {
    mount([appointment()])
    await screen.findByRole('button', { name: /Ana Test/ })
    const chips = screen.getByRole('group', { name: 'Stylist' })
    expect(chips).toHaveClass('no-scrollbar')
    expect(within(chips).getByLabelText('Show cancelled ones too')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeInTheDocument()
  })

  it('has no status filter in the day view', async () => {
    mount([appointment()])
    await screen.findByRole('button', { name: /Ana Test/ })
    expect(screen.queryByLabelText('Status')).toBeNull()
  })

  it('"Mine" hides the other barbers columns without asking the API again', async () => {
    const user = userEvent.setup()
    const fetchMock = mount([appointment(), appointment({ id: 'b1', barber_id: 'demo-2', barber_name: 'Boss', customer_name: 'Boss Customer' })])
    await screen.findByRole('button', { name: /Ana Test/ })
    expect(screen.getByRole('group', { name: 'Boss' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Mine' }))

    expect(screen.queryByRole('group', { name: 'Boss' })).toBeNull()
    expect(screen.getByRole('group', { name: 'Demo' })).toBeInTheDocument()
    expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('barber_id='))).toBe(false)
  })

  it('refetches every 60 seconds while the tab is visible', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const fetchMock = mount([appointment()])
    await screen.findByRole('button', { name: /Ana Test/ })
    const count = () => fetchMock.mock.calls.filter((c) => String(c[0]).includes('/staff/appointments')).length
    expect(count()).toBe(1)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(count()).toBe(2)
  })

  it('shows a retry for a failed load', async () => {
    signedIn(barberAccount)
    stubFetch({
      'GET /auth/me': [200, barberAccount],
      'GET /barbers': [200, BARBERS],
      'GET /staff/appointments': [500, { detail: 'boom' }],
    })
    renderStaff(<Appointments />, { path: '/staff/appointments?date=2026-12-02' })
    expect(await screen.findByText('Something went wrong. Try again.')).toBeInTheDocument()
    expect(screen.queryByText('boom')).toBeNull()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})
