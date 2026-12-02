import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { appointment, BARBERS } from '../../../test/appointmentFixtures.js'
import { barberAccount, renderStaff, signedIn, stubFetch } from '../../../test/staffTestUtils.jsx'
import Appointments from './Appointments.jsx'

const ITEMS = [
  appointment({ id: 'm', date: '2026-11-30', customer_name: 'Monday Customer' }),
  appointment({ id: 'w', date: '2026-12-02', customer_name: 'Wednesday Customer' }),
  appointment({ id: 'w2', date: '2026-12-02', time: '11:00', end_time: '11:30', customer_name: 'Late Wednesday' }),
]

function mount(path = '/staff/appointments?view=week&date=2026-12-02') {
  signedIn(barberAccount)
  const fetchMock = stubFetch({
    'GET /auth/me': [200, barberAccount],
    'GET /barbers': [200, BARBERS],
    'GET /staff/appointments?': [200, ITEMS],
  })
  renderStaff(
    <Routes>
      <Route path="staff/appointments" element={<Appointments />} />
    </Routes>,
    { path },
  )
  return fetchMock
}

const listUrls = (fetchMock) =>
  fetchMock.mock.calls.map((c) => String(c[0])).filter((u) => u.includes('/staff/appointments?'))

beforeEach(() => sessionStorage.clear())
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Appointments (week view)', () => {
  it('fetches Monday to Sunday and groups the phone list by day', async () => {
    const fetchMock = mount()
    await screen.findByText('Monday Customer')

    expect(listUrls(fetchMock)[0]).toContain('from=2026-11-30&to=2026-12-06')
    const wednesday = screen.getByRole('region', { name: /2 decembrie|2 December|december 2|2\. december/i })
    expect(within(wednesday).getByText('Wednesday Customer')).toBeInTheDocument()
    expect(within(wednesday).getByText('Late Wednesday')).toBeInTheDocument()
    expect(within(wednesday).queryByText('Monday Customer')).toBeNull()
  })

  it('moves a whole week with the arrows', async () => {
    const user = userEvent.setup()
    const fetchMock = mount()
    await screen.findByText('Monday Customer')
    await user.click(screen.getByRole('button', { name: 'Next week' }))
    await vi.waitFor(() => expect(listUrls(fetchMock).some((u) => u.includes('from=2026-12-07&to=2026-12-13'))).toBe(true))
  })

  it('shows seven day columns on wide screens', async () => {
    vi.stubGlobal('matchMedia', (query) => ({
      matches: true,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    mount()
    await screen.findByText('Monday Customer')
    expect(document.querySelectorAll('section[aria-label]')).toHaveLength(7)
  })

  it('switching to a day from the week strip opens the day view', async () => {
    const user = userEvent.setup()
    const fetchMock = mount()
    await screen.findByText('Monday Customer')
    const strip = screen.getByRole('list', { name: 'Pick a day' })
    await user.click(within(strip).getAllByRole('button')[1]) // Tuesday
    await vi.waitFor(() => expect(listUrls(fetchMock).some((u) => u.includes('from=2026-12-01&to=2026-12-01'))).toBe(true))
  })
})
