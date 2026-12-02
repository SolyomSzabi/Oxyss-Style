import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { appointment, BARBERS, SERVICES } from '../../../../test/appointmentFixtures.js'
import { adminAccount, barberAccount, jsonResponse, renderStaff, signedIn, stubFetch } from '../../../../test/staffTestUtils.jsx'
import DayTimeline from './DayTimeline.jsx'

// 2026-12-02 10:00 in Bucharest. 2026-12-07 is a Monday in the future.
const NOW = new Date('2026-12-02T08:00:00Z')
const DAY = '2026-12-07'
const block = (overrides = {}) => ({
  id: 'b1',
  start_date: DAY,
  end_date: DAY,
  barber_id: 'demo-1',
  service_id: null,
  category: null,
  reason: null,
  ...overrides,
})

function mount({ account = barberAccount, items = [], blocks = [], onPost } = {}) {
  signedIn(account)
  const fetchMock = stubFetch({
    'GET /auth/me': [200, account],
    'GET /services': [200, SERVICES],
    'GET /barbers/': [200, SERVICES],
    'GET /staff/breaks': [200, []],
    'GET /staff/blocks': () => [200, blocks],
    'GET /staff/appointments?': () => [200, items],
    'POST /staff/blocks': onPost ?? (() => jsonResponse(201, block())),
    'DELETE /staff/blocks/': () => jsonResponse(204),
  })
  renderStaff(<DayTimeline date={DAY} barbers={BARBERS} barberFilter="" showCancelled={false} />)
  return fetchMock
}

const calls = (fetchMock, method) => fetchMock.mock.calls.filter((c) => c[1]?.method === method)
const header = (name) => screen.findByRole('button', { name: `Day off options for ${name}` })

beforeEach(() => {
  sessionStorage.clear()
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: NOW, shouldAdvanceTime: true })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('day off from the column header', () => {
  it('is offered on the own column for a barber, not on a colleague\'s', async () => {
    mount()
    await header('Demo')
    expect(screen.queryByRole('button', { name: 'Day off options for Boss' })).toBeNull()
  })

  it('is offered on every active column for an admin', async () => {
    mount({ account: adminAccount })
    await header('Demo')
    expect(await header('Boss')).toBeInTheDocument()
  })

  it('creates a one-day block for the barber with an optional reason', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const fetchMock = mount()
    await user.click(await header('Demo'))
    const sheet = await screen.findByRole('dialog')

    await user.type(within(sheet).getByLabelText('Reason (optional)'), 'Dentist')
    await user.click(within(sheet).getByRole('button', { name: /^Day off on/ }))

    await waitFor(() => expect(calls(fetchMock, 'POST')).toHaveLength(1))
    expect(JSON.parse(calls(fetchMock, 'POST')[0][1].body)).toEqual({
      start_date: DAY,
      end_date: DAY,
      barber_id: 'demo-1',
      reason: 'Dentist',
    })
    expect(await screen.findByText('Day off added')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('leaves the reason out when empty', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const fetchMock = mount()
    await user.click(await header('Demo'))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /^Day off on/ }))
    await waitFor(() => expect(calls(fetchMock, 'POST')).toHaveLength(1))
    expect(JSON.parse(calls(fetchMock, 'POST')[0][1].body)).not.toHaveProperty('reason')
  })

  it('needs a second tap when the barber has bookings, and says they are not cancelled', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const fetchMock = mount({
      items: [
        appointment({ date: DAY, time: '10:00', end_time: '10:30' }),
        appointment({ id: 'x', date: DAY, time: '11:30', end_time: '12:00', status: 'pending' }),
        appointment({ id: 'c', date: DAY, time: '13:00', end_time: '13:30', status: 'cancelled' }),
        appointment({ id: 'o', date: DAY, time: '14:00', end_time: '14:30', barber_id: 'demo-2', barber_name: 'Boss' }),
      ],
    })
    await user.click(await header('Demo'))
    const sheet = await screen.findByRole('dialog')

    expect(within(sheet).getByText('Bookings that day: 2 (10:00, 11:30). They are NOT cancelled automatically.')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: /^Day off on/ }))
    expect(calls(fetchMock, 'POST')).toHaveLength(0)
    await user.click(within(sheet).getByRole('button', { name: 'Tap again to confirm' }))

    await waitFor(() => expect(calls(fetchMock, 'POST')).toHaveLength(1))
  })

  it('removes a day off that is exactly this barber and this day', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const fetchMock = mount({ blocks: [block()] })
    await user.click(await header('Demo'))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).queryByRole('button', { name: /^Day off on/ })).toBeNull()

    await user.click(within(sheet).getByRole('button', { name: 'Remove day off' }))

    await waitFor(() => expect(calls(fetchMock, 'DELETE')).toHaveLength(1))
    expect(String(calls(fetchMock, 'DELETE')[0][0])).toContain('/staff/blocks/b1')
    expect(await screen.findByText('Day off removed')).toBeInTheDocument()
  })

  it('does not remove or add over a longer absence or a closure, and points to the Schedule page', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    mount({ blocks: [block({ id: 'long', end_date: '2026-12-09' })] })
    await user.click(await header('Demo'))
    const sheet = await screen.findByRole('dialog')

    expect(within(sheet).getByText(/longer absence or a closure/)).toBeInTheDocument()
    expect(within(sheet).queryByRole('button', { name: 'Remove day off' })).toBeNull()
    expect(within(sheet).queryByRole('button', { name: /^Day off on/ })).toBeNull()
    expect(within(sheet).getByRole('link', { name: 'Open the Schedule page' })).toHaveAttribute('href', '/staff/schedule')
  })

  it('shows a failure and keeps the sheet', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    mount({ onPost: () => jsonResponse(403, { detail: 'no' }) })
    await user.click(await header('Demo'))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /^Day off on/ }))
    expect(await screen.findByText('You are not allowed to do this.')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})
