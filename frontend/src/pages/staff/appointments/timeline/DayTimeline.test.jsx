import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { appointment, BARBERS, SERVICES } from '../../../../test/appointmentFixtures.js'
import { barberAccount, renderStaff, signedIn, stubFetch } from '../../../../test/staffTestUtils.jsx'
import DayTimeline from './DayTimeline.jsx'

// The shop-local "now": 2026-12-02 10:00 in Bucharest (UTC+2).
const NOW = new Date('2026-12-02T08:00:00Z')

function mount(items, { date = '2026-12-02', breaks = [], blocks = [], barberFilter = '', barbers = BARBERS } = {}) {
  signedIn(barberAccount)
  const fetchMock = stubFetch({
    'GET /auth/me': [200, barberAccount],
    'GET /services': [200, SERVICES],
    'GET /staff/breaks': [200, breaks],
    'GET /staff/blocks': [200, blocks],
    'GET /staff/appointments?': [200, items],
  })
  renderStaff(<DayTimeline date={date} barbers={barbers} barberFilter={barberFilter} showCancelled={false} />)
  return fetchMock
}

beforeEach(() => {
  sessionStorage.clear()
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: NOW, shouldAdvanceTime: true })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('DayTimeline', () => {
  it('opens the booking in a sheet when it is tapped, and closes it again', async () => {
    const user = userEvent.setup()
    mount([appointment({ time: '15:00', end_time: '15:30' })])

    await user.click(await screen.findByRole('button', { name: /Ana Test/ }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText('Ana Test')).toBeInTheDocument()

    await user.click(within(sheet).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows one column per barber and read-only ones for inactive barbers with bookings', async () => {
    mount([
      appointment({ time: '15:00', end_time: '15:30' }),
      appointment({ id: 'x', barber_id: 'gone', barber_name: 'Gone Barber', customer_name: 'Old Customer' }),
    ])

    await screen.findByRole('button', { name: /Old Customer/ })
    const names = screen.getAllByRole('group').map((g) => g.getAttribute('aria-label'))
    expect(names).toEqual(['Demo', 'Boss', 'Gone Barber'])
    expect(screen.getByText('No longer active')).toBeInTheDocument()
  })

  it('the barber filter hides the other columns', async () => {
    mount([appointment({ time: '15:00', end_time: '15:30' })], { barberFilter: 'demo-2' })

    await screen.findByRole('group', { name: 'Boss' })
    expect(screen.queryByRole('group', { name: 'Demo' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Ana Test/ })).toBeNull()
  })

  it('draws the now line only on today and moves it every minute', async () => {
    mount([])
    const line = await screen.findByTestId('now-line')
    expect(line).toHaveTextContent('10:00')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_100)
    })
    expect(screen.getByTestId('now-line')).toHaveTextContent('10:01')
  })

  it('has no now line on other days', async () => {
    mount([], { date: '2026-12-03' })
    await screen.findByRole('region', { name: 'Day schedule' })
    expect(screen.queryByTestId('now-line')).toBeNull()
  })

  it('labels past bookings', async () => {
    mount([
      appointment({ id: 'p', time: '09:00', end_time: '09:30', customer_name: 'Past Customer' }),
      appointment({ id: 'f', time: '15:00', end_time: '15:30', customer_name: 'Future Customer' }),
    ])

    const past = await screen.findByRole('button', { name: /Past Customer/ })
    expect(past).toHaveAccessibleName(/Past/)
    expect(within(past).getByText('Past')).toBeInTheDocument()
    expect(within(screen.getByRole('button', { name: /Future Customer/ })).queryByText('Past')).toBeNull()
  })

  it('marks the booking that is going on, and no other', async () => {
    mount([
      appointment({ id: 'n', time: '09:45', end_time: '10:15', customer_name: 'In The Chair' }),
      appointment({ id: 'f', time: '10:15', end_time: '10:45', customer_name: 'Next One' }),
    ])

    const now = await screen.findByRole('button', { name: /In The Chair/ })
    expect(within(now).getByText('Now')).toBeInTheDocument()
    expect(within(screen.getByRole('button', { name: /Next One/ })).queryByText('Now')).toBeNull()
  })

  it('explains the colours', async () => {
    mount([])
    const legend = await screen.findByRole('list', { name: 'Legend' })
    expect(within(legend).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Men',
      'Women',
      'Children',
      'Already over',
      'In progress',
    ])
  })

  it('names the status in words and lets small blocks drop the lower-priority lines', async () => {
    mount([
      appointment({ id: 's', time: '15:00', end_time: '15:15', duration_minutes: 15, customer_name: 'Short One' }),
      appointment({ id: 'l', time: '16:00', end_time: '17:00', duration_minutes: 60, customer_name: 'Long One', status: 'pending' }),
    ])

    const short = await screen.findByRole('button', { name: /Short One/ })
    expect(short).toHaveAccessibleName('15:00–15:15, Short One, Haircut, Men, Confirmed, Demo')
    expect(within(short).queryByText('Haircut')).toBeNull()
    expect(within(short).getByText('Short One')).toBeInTheDocument() // even the shortest says who comes
    const long = screen.getByRole('button', { name: /Long One/ })
    expect(within(long).getByText('Pending')).toBeInTheDocument()
    expect(within(long).getByText('Haircut')).toBeInTheDocument()
  })

  it('stretches the grid to bookings outside the usual hours', async () => {
    mount([appointment({ time: '07:30', end_time: '08:00' })])
    await screen.findByRole('button', { name: /Ana Test/ })
    expect(screen.getByText('07:00')).toBeInTheDocument()
  })

  it('shows breaks with their title, blocks with the reason and block hints in the header', async () => {
    mount([], {
      breaks: [{ id: 'k', barber_id: 'demo-1', date: '2026-12-02', start_time: '12:00', end_time: '13:00', title: 'Lunch' }],
      blocks: [
        { id: 'b', start_date: '2026-12-02', end_date: '2026-12-02', barber_id: 'demo-2', service_id: null, category: null, reason: 'Vacation' },
        { id: 'w', start_date: '2026-12-01', end_date: '2026-12-05', barber_id: null, service_id: null, category: 'women', reason: null },
      ],
    })

    expect(await screen.findByText('Lunch')).toBeInTheDocument()
    expect(screen.getByText('Not available: Vacation')).toBeInTheDocument()
    expect(screen.getAllByText('Not bookable: Women')).toHaveLength(2)
  })

  it('shows the after-hours band and an empty grid on a closed day', async () => {
    mount([], { date: '2026-12-06' })
    await screen.findByRole('region', { name: 'Day schedule' })
    expect(screen.getByText('No appointments on this day.')).toBeInTheDocument()
    expect(screen.queryByText('After hours')).toBeNull()
  })

  it('shows the after-hours band on a working day', async () => {
    mount([])
    expect((await screen.findAllByText('After hours')).length).toBe(2)
  })
})
