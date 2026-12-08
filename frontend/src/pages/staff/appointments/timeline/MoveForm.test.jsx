import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { appointment, BARBERS, SERVICES } from '../../../../test/appointmentFixtures.js'
import { adminAccount, barberAccount, jsonResponse, renderStaff, signedIn, stubFetch } from '../../../../test/staffTestUtils.jsx'
import DayTimeline from './DayTimeline.jsx'

// 2026-12-02 10:00 in Bucharest (UTC+2). The shown day, a Monday, is in the future.
const NOW = new Date('2026-12-02T08:00:00Z')
const DAY = '2026-12-07'
const THREE = [...BARBERS, { id: 'demo-3', name: 'Third', image_url: null }]

const booking = (overrides = {}) => appointment({ date: DAY, ...overrides })
const posts = (fetchMock) => fetchMock.mock.calls.filter((c) => c[1]?.method === 'POST')
const listCalls = (fetchMock) => fetchMock.mock.calls.filter((c) => String(c[0]).includes('/staff/appointments?'))

function mount(items, { account = barberAccount, move } = {}) {
  signedIn(account)
  const fetchMock = stubFetch({
    'GET /auth/me': [200, account],
    'GET /services': [200, SERVICES],
    'GET /barbers/demo-1/services': [200, SERVICES],
    'GET /barbers/demo-2/services': [200, [SERVICES[0]]],
    'GET /barbers/demo-3/services': [200, [SERVICES[1]]],
    'GET /staff/breaks': [200, []],
    'GET /staff/blocks': [200, []],
    'GET /staff/appointments?': () => [200, items],
    'POST /staff/appointments/': move ?? (() => jsonResponse(200, items[0])),
  })
  renderStaff(<DayTimeline date={DAY} barbers={THREE} barberFilter="" showCancelled={false} />)
  return fetchMock
}

/** Opens the sheet with a tap and the form with the keyboard. */
async function openForm(user) {
  await user.click(await screen.findByRole('button', { name: /Ana Test/ }))
  const opener = await screen.findByRole('button', { name: 'Move this booking' })
  opener.focus()
  await user.keyboard('{Enter}')
  await screen.findByLabelText('Date')
}

beforeEach(() => {
  sessionStorage.clear()
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: NOW, shouldAdvanceTime: true })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('MoveForm', () => {
  it('works with the keyboard alone: open, tab through the fields, save with Enter', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const fetchMock = mount([booking()], { move: () => jsonResponse(200, booking({ time: '11:30', end_time: '12:00' })) })
    await openForm(user)

    expect(screen.getByLabelText('Date')).toHaveFocus() // focus moves into the form
    await user.tab()
    const time = screen.getByLabelText('Time')
    expect(time).toHaveFocus()
    await user.selectOptions(time, '11:30')
    await user.tab()
    expect(screen.getByRole('button', { name: 'Move' })).toHaveFocus()
    await user.keyboard('{Enter}')

    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1))
    expect(JSON.parse(posts(fetchMock)[0][1].body)).toEqual({
      target: { barber_id: 'demo-1', date: DAY, time: '11:30' },
      expected: { barber_id: 'demo-1', date: DAY, time: '10:00' },
    })
    expect(await screen.findByText('Moved, the customer gets an email.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('offers times every 5 minutes from opening to the end of the after-hours window', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    mount([booking()])
    await openForm(user)

    const values = within(screen.getByLabelText('Time')).getAllByRole('option').map((o) => o.value)
    expect(values.slice(0, 3)).toEqual(['', '09:00', '09:05'])
    expect(values.at(-1)).toBe('20:30') // a 30-minute haircut with an after-hours price
  })

  it('moves to another day, which takes the booking off this day', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const fetchMock = mount([booking()], {
      move: () => jsonResponse(200, booking({ date: '2026-12-08', time: '12:00', end_time: '12:30' })),
    })
    await openForm(user)

    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-08' } })
    expect(screen.getByLabelText('Time')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Move' })).toBeDisabled()
    await user.selectOptions(screen.getByLabelText('Time'), '12:00')
    await user.click(screen.getByRole('button', { name: 'Move' }))

    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1))
    expect(JSON.parse(posts(fetchMock)[0][1].body).target).toEqual({ barber_id: 'demo-1', date: '2026-12-08', time: '12:00' })
    await waitFor(() => expect(screen.queryByRole('button', { name: /Ana Test/ })).toBeNull())
  })

  it('says so when the shop is closed that day', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    mount([booking()])
    await openForm(user)

    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-13' } })

    expect(screen.getByText('The shop is closed on that day.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Move' })).toBeDisabled()
  })

  it('has no barber choice for a barber', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    mount([booking()])
    await openForm(user)
    expect(screen.queryByLabelText('Stylist')).toBeNull()
  })

  it('lets an admin pick only barbers who offer the service', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const fetchMock = mount([booking()], { account: adminAccount })
    await waitFor(() => expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('/barbers/demo-3/services'))).toBe(true))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50)
    })
    await openForm(user)

    const barber = screen.getByLabelText('Stylist')
    expect(within(barber).getAllByRole('option').map((o) => o.textContent)).toEqual(['Demo', 'Boss'])
    await user.selectOptions(barber, 'demo-2')
    await user.click(screen.getByRole('button', { name: 'Move' }))

    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1))
    expect(JSON.parse(posts(fetchMock)[0][1].body).target.barber_id).toBe('demo-2')
  })

  it('reloads and explains a 409, and keeps the form for another try', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const fetchMock = mount([booking()], { move: () => jsonResponse(409, { detail: 'taken' }) })
    await openForm(user)
    const before = listCalls(fetchMock).length

    await user.selectOptions(screen.getByLabelText('Time'), '11:00')
    await user.click(screen.getByRole('button', { name: 'Move' }))

    expect(await screen.findByText(/Something changed in the meantime/)).toBeInTheDocument()
    await waitFor(() => expect(listCalls(fetchMock).length).toBeGreaterThan(before))
    expect(screen.getByLabelText('Time')).toBeInTheDocument()
  })

  it('explains a move limit', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    mount([booking()], { move: () => jsonResponse(429, { detail: 'move_limit_reached' }) })
    await openForm(user)

    await user.selectOptions(screen.getByLabelText('Time'), '11:00')
    await user.click(screen.getByRole('button', { name: 'Move' }))

    expect(await screen.findByText('This booking was moved too many times in the last hour. Try later or call the customer.')).toBeInTheDocument()
  })

  it('is not offered for bookings that cannot move', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    mount([booking({ status: 'completed' })])
    await user.click(await screen.findByRole('button', { name: /Ana Test/ }))
    await screen.findByRole('dialog')
    expect(screen.queryByRole('button', { name: 'Move this booking' })).toBeNull()
  })
})
