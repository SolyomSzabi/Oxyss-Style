import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { appointment, BARBERS, SERVICES } from '../../../../test/appointmentFixtures.js'
import { adminAccount, barberAccount, jsonResponse, renderStaff, signedIn, stubFetch } from '../../../../test/staffTestUtils.jsx'
import { mouse, pointer, stubLayout, touch, xOf, yOf } from '../../../../test/timelineTestUtils.js'
import DayTimeline from './DayTimeline.jsx'

// 2026-12-02 10:00 in Bucharest (UTC+2). 2026-12-07 is a Monday in the future.
const NOW = new Date('2026-12-02T08:00:00Z')
const DAY = '2026-12-07'

function mount({ date = DAY, account = barberAccount, items = [], breaks = [] } = {}) {
  signedIn(account)
  const fetchMock = stubFetch({
    'GET /auth/me': [200, account],
    'GET /services': [200, SERVICES],
    'GET /barbers/': [200, SERVICES],
    'GET /staff/breaks': () => [200, breaks],
    'GET /staff/blocks': [200, []],
    'GET /staff/appointments?': () => [200, items],
    'POST /staff/breaks': () => jsonResponse(201, { id: 'k1' }),
  })
  renderStaff(<DayTimeline date={date} barbers={BARBERS} barberFilter="" showCancelled={false} />)
  return fetchMock
}

const column = (id) => document.querySelector(`[data-barber="${id}"]`)
const posts = (fetchMock) => fetchMock.mock.calls.filter((c) => c[1]?.method === 'POST')

/** A tap: pointer down and up at the same spot of a column. */
async function tap(id, time, init = mouse) {
  await screen.findByRole('region', { name: 'Day schedule' })
  const target = column(id)
  const col = id === 'demo-1' ? 0 : 1
  pointer('pointerdown', target, { ...init, clientX: xOf(col), clientY: yOf(time) })
  pointer('pointerup', target, { ...init, clientX: xOf(col), clientY: yOf(time) })
}

beforeEach(() => {
  sessionStorage.clear()
  stubLayout()
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: NOW, shouldAdvanceTime: true })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('tapping an empty place', () => {
  it('opens a sheet titled with the time snapped down to 15 minutes and the barber', async () => {
    mount()
    await tap('demo-1', '14:40')
    const sheet = await screen.findByRole('dialog', { name: '14:30, Demo' })
    expect(within(sheet).getByRole('button', { name: 'Add a booking here' })).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Add a break here' })).toBeInTheDocument()
  })

  it('also works with a finger', async () => {
    mount()
    await tap('demo-1', '09:07', touch)
    expect(await screen.findByRole('dialog', { name: '09:00, Demo' })).toBeInTheDocument()
  })

  it('offers a barber a booking in a colleague\'s column, but not a break', async () => {
    mount()
    await tap('demo-2', '14:30')
    const sheet = await screen.findByRole('dialog', { name: '14:30, Boss' })
    expect(within(sheet).getByRole('button', { name: 'Add a booking here' })).toBeInTheDocument()
    expect(within(sheet).queryByRole('button', { name: 'Add a break here' })).toBeNull()
  })

  it('lets an admin use any active column', async () => {
    mount({ account: adminAccount })
    await tap('demo-1', '14:30')
    expect(await screen.findByRole('dialog', { name: '14:30, Demo' })).toBeInTheDocument()
  })

  it('is not offered for times that are over, but is for later today', async () => {
    mount({ date: '2026-12-02' }) // it is 10:00 now
    await tap('demo-1', '09:15')
    expect(screen.queryByRole('dialog')).toBeNull()
    await tap('demo-1', '10:15')
    expect(await screen.findByRole('dialog', { name: '10:15, Demo' })).toBeInTheDocument()
  })

  it('ignores a scroll (pointercancel), a drag-like movement and a tap on a booking', async () => {
    mount({ items: [appointment({ date: DAY, time: '15:00', end_time: '15:30' })] })
    await screen.findByRole('button', { name: /Ana Test/ })
    const target = column('demo-1')

    pointer('pointerdown', target, { ...touch, clientX: xOf(0), clientY: yOf('12:00') })
    pointer('pointercancel', target, { ...touch, clientX: xOf(0), clientY: yOf('12:00') })
    pointer('pointerup', target, { ...touch, clientX: xOf(0), clientY: yOf('12:00') })

    pointer('pointerdown', target, { ...mouse, clientX: xOf(0), clientY: yOf('12:00') })
    pointer('pointerup', target, { ...mouse, clientX: xOf(0), clientY: yOf('12:00') + 40 })

    expect(screen.queryByRole('dialog')).toBeNull()
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole('button', { name: /Ana Test/ }))
    expect(await screen.findByRole('dialog', { name: /Appointment at 15:00/ })).toBeInTheDocument()
  })

  it('is ignored while a moved booking waits for Save', async () => {
    mount({ items: [appointment({ date: DAY, time: '10:00', end_time: '10:30' })] })
    const block = await screen.findByRole('button', { name: /Ana Test/ })
    const top = yOf('10:00')
    pointer('pointerdown', block, { ...mouse, clientX: xOf(0), clientY: top + 10 })
    pointer('pointermove', block, { ...mouse, clientX: xOf(0) + 8, clientY: top + 10 })
    pointer('pointermove', block, { ...mouse, clientX: xOf(0), clientY: yOf('09:30') + 10 })
    pointer('pointerup', block, { ...mouse, clientX: xOf(0), clientY: yOf('09:30') + 10 })
    await screen.findByRole('group', { name: 'Confirm the move' })

    await tap('demo-1', '16:00')

    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('the empty place sheet', () => {
  it('opens the booking page with the barber, day and time filled in, and a way back', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    mount({ account: adminAccount })
    await tap('demo-1', '14:40')

    await user.click(await screen.findByRole('button', { name: 'Add a booking here' }))

    expect(screen.getByTestId('location')).toHaveTextContent(
      '/staff/appointments/new?barber=demo-1&date=2026-12-07&time=14%3A30',
    )
  })

  it('adds a break with the quick buttons and says so', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const fetchMock = mount()
    await tap('demo-1', '14:40')
    await user.click(await screen.findByRole('button', { name: 'Add a break here' }))

    expect(screen.getByLabelText('From')).toHaveValue('870') // 14:30
    await user.click(screen.getByRole('button', { name: '1 hour' }))
    await user.clear(screen.getByLabelText('Title (optional)'))
    await user.type(screen.getByLabelText('Title (optional)'), 'Lunch')
    await user.click(screen.getByRole('button', { name: 'Add break' }))

    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1))
    expect(JSON.parse(posts(fetchMock)[0][1].body)).toEqual({
      barber_id: 'demo-1',
      date: DAY,
      start_time: '14:30',
      end_time: '15:30',
      title: 'Lunch',
    })
    expect(await screen.findByText('Break added')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('"until end of day" is closing time, or the end of the after-hours window after closing', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    mount()
    await tap('demo-1', '14:40')
    await user.click(await screen.findByRole('button', { name: 'Add a break here' }))
    await user.click(screen.getByRole('button', { name: 'Until end of day' }))
    expect(screen.getByLabelText('To')).toHaveValue(String(19 * 60))

    await user.selectOptions(screen.getByLabelText('From'), String(19 * 60 + 30))
    await user.click(screen.getByRole('button', { name: 'Until end of day' }))
    expect(screen.getByLabelText('To')).toHaveValue(String(21 * 60))
  })

  it('refuses an overlap with another break and warns about bookings in the break', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    mount({
      items: [appointment({ date: DAY, time: '14:45', end_time: '15:15' })],
      breaks: [{ id: 'k', barber_id: 'demo-1', date: DAY, start_time: '16:00', end_time: '17:00', title: 'Lunch' }],
    })
    await tap('demo-1', '14:30')
    await user.click(await screen.findByRole('button', { name: 'Add a break here' }))

    expect(screen.getByText('Bookings in this break: 1. They stay as they are.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add break' })).toBeEnabled()

    await user.selectOptions(screen.getByLabelText('To'), String(16 * 60 + 30))
    expect(screen.getByText('This overlaps another break.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add break' })).toBeDisabled()
  })
})
