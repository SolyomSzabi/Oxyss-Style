import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { appointment, BARBERS } from '../../../test/appointmentFixtures.js'
import { barberAccount, renderStaff, signedIn, stubFetch } from '../../../test/staffTestUtils.jsx'
import Appointments from './Appointments.jsx'

function mount(items, path = '/staff/appointments?date=2026-12-02') {
  signedIn(barberAccount)
  const fetchMock = stubFetch({
    'GET /auth/me': [200, barberAccount],
    'GET /barbers': [200, BARBERS],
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
  it('lists the day with times, service, price and contact links', async () => {
    mount([appointment({ note: 'Please\nuse the clipper' })])

    expect(await screen.findByText('Ana Test')).toBeInTheDocument()
    expect(screen.getByText(/^10:00/)).toBeInTheDocument()
    expect(screen.getByText('Haircut')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '+40712345678' })).toHaveAttribute('href', 'tel:+40712345678')
    expect(screen.getByRole('link', { name: 'ana@example.com' })).toHaveAttribute('href', 'mailto:ana@example.com')
    expect(screen.getByText(/use the clipper/)).toHaveClass('whitespace-pre-line')
  })

  it('asks the API for the day and for all barbers by default', async () => {
    const fetchMock = mount([])
    await screen.findByText('No appointments on this day.')
    const url = fetchMock.mock.calls.map((c) => String(c[0])).find((u) => u.includes('/staff/appointments'))
    expect(url).toContain('from=2026-12-02&to=2026-12-02')
    expect(url).not.toContain('barber_id')
  })

  it('renders customer text as text, never as markup', async () => {
    mount([appointment({ customer_name: '<img src=x onerror=alert(1)>', note: '<b>bold</b>' })])
    expect(await screen.findByText('<img src=x onerror=alert(1)>')).toBeInTheDocument()
    expect(document.querySelector('img')).toBeNull()
    expect(document.querySelector('b')).toBeNull()
  })

  it('shows a dash instead of links for anonymized appointments', async () => {
    mount([appointment({ customer_name: '', customer_phone: null, customer_email: null })])
    expect(await screen.findByText('Customer details were erased')).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('hides cancelled appointments until asked', async () => {
    const user = userEvent.setup()
    mount([appointment(), appointment({ id: 'a2', time: '11:00', end_time: '11:30', customer_name: 'Bela Cancelled', status: 'cancelled' })])
    await screen.findByText('Ana Test')
    expect(screen.queryByText('Bela Cancelled')).toBeNull()
    await user.click(screen.getByLabelText('Show cancelled ones too'))
    expect(await screen.findByText('Bela Cancelled')).toBeInTheDocument()
  })

  it('"Mine" asks the API for the own barber only', async () => {
    const user = userEvent.setup()
    const fetchMock = mount([appointment()])
    await screen.findByText('Ana Test')
    await user.click(screen.getByRole('button', { name: 'Mine' }))
    await waitFor(() =>
      expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('barber_id=demo-1'))).toBe(true),
    )
  })

  it('refetches every 60 seconds while the tab is visible', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const fetchMock = mount([appointment()])
    await screen.findByText('Ana Test')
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
