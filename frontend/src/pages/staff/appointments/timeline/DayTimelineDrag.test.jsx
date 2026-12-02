import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { appointment, BARBERS, SERVICES } from '../../../../test/appointmentFixtures.js'
import { adminAccount, barberAccount, jsonResponse, renderStaff, signedIn, stubFetch } from '../../../../test/staffTestUtils.jsx'
import DayTimeline from './DayTimeline.jsx'

// 2026-12-02 10:00 in Bucharest (UTC+2). The shown day, a Monday, is in the future.
const NOW = new Date('2026-12-02T08:00:00Z')
const DAY = '2026-12-07'
const COLUMN_TOP = 100
const COLUMN_LEFT = 48
const COLUMN_WIDTH = 112

/** jsdom has no layout: lay the grid out by hand (2 px per minute from 09:00, columns 112 px). */
function stubLayout() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
    const box = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top })
    if (this.getAttribute('role') === 'region') return box(0, 0, 400, 600)
    const column = this.closest?.('[data-column]')
    if (column) {
      const index = [...document.querySelectorAll('[data-column]')].indexOf(column)
      const left = COLUMN_LEFT + index * COLUMN_WIDTH
      if (this === column) return box(left, COLUMN_TOP, COLUMN_WIDTH, 1440)
      return box(left, COLUMN_TOP + parseFloat(this.style.top || 0), COLUMN_WIDTH, parseFloat(this.style.height || 0))
    }
    return box(0, 0, 0, 0)
  })
}

const yOf = (time) => {
  const [h, m] = time.split(':').map(Number)
  return COLUMN_TOP + (h * 60 + m - 540) * 2
}
const xOf = (column) => COLUMN_LEFT + column * COLUMN_WIDTH + 56

function pointer(type, target, init) {
  const Ctor = window.PointerEvent ?? window.MouseEvent
  const event = new Ctor(type, { bubbles: true, cancelable: true, button: 0, ...init })
  if (event.pointerId === undefined) Object.defineProperty(event, 'pointerId', { value: init.pointerId })
  if (event.pointerType === undefined) Object.defineProperty(event, 'pointerType', { value: init.pointerType })
  act(() => {
    target.dispatchEvent(event)
  })
}
const mouse = { pointerId: 1, pointerType: 'mouse' }
const touch = { pointerId: 2, pointerType: 'touch' }

function mount(items, { account = barberAccount, move } = {}) {
  signedIn(account)
  const fetchMock = stubFetch({
    'GET /auth/me': [200, account],
    'GET /services': [200, SERVICES],
    'GET /barbers/demo-1/services': [200, SERVICES],
    'GET /barbers/demo-2/services': [200, [SERVICES[0]]],
    'GET /staff/breaks': [200, []],
    'GET /staff/blocks': [200, []],
    'GET /staff/appointments?': () => [200, items],
    'POST /staff/appointments/': move ?? (() => jsonResponse(200, items[0])),
  })
  renderStaff(<DayTimeline date={DAY} barbers={BARBERS} barberFilter="" showCancelled={false} />)
  return fetchMock
}

const booking = (overrides = {}) => appointment({ date: DAY, ...overrides })
const posts = (fetchMock) => fetchMock.mock.calls.filter((c) => c[1]?.method === 'POST')
const listCalls = (fetchMock) => fetchMock.mock.calls.filter((c) => String(c[0]).includes('/staff/appointments?'))

/** Mouse drag of `block` (grabbed 10 px below its top) to the top-edge time `time` in `column`. */
function dragMouse(block, time, column = 0, { release = true } = {}) {
  const top = parseFloat(block.style.top) + COLUMN_TOP
  pointer('pointerdown', block, { ...mouse, clientX: xOf(0), clientY: top + 10 })
  pointer('pointermove', block, { ...mouse, clientX: xOf(0) + 8, clientY: top + 10 })
  pointer('pointermove', block, { ...mouse, clientX: xOf(column), clientY: yOf(time) + 10 })
  if (release) pointer('pointerup', block, { ...mouse, clientX: xOf(column), clientY: yOf(time) + 10 })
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

describe('drag to move', () => {
  it('shows "Move to ...? Save / Cancel" after a valid drop and saves nothing yet', async () => {
    const fetchMock = mount([booking()])
    const block = await screen.findByRole('button', { name: /Ana Test/ })

    dragMouse(block, '09:30')

    const bar = await screen.findByRole('group', { name: 'Confirm the move' })
    expect(within(bar).getByText('Move to 09:30, Demo?')).toBeInTheDocument()
    expect(within(bar).getByRole('button', { name: 'Save' })).toHaveFocus()
    expect(screen.getByTestId('drag-ghost')).toHaveTextContent('09:30 · Demo')
    expect(posts(fetchMock)).toHaveLength(0)
    expect(screen.queryByRole('dialog')).toBeNull() // the click after a drag does not open the sheet
  })

  it('Save sends the target and the expected place, then shows the answer and a notice', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const fetchMock = mount([booking({ id: 'a1' })], {
      move: () => jsonResponse(200, booking({ id: 'a1', time: '09:30', end_time: '10:00' })),
    })
    dragMouse(await screen.findByRole('button', { name: /Ana Test/ }), '09:30')

    await user.click(await screen.findByRole('button', { name: 'Save' }))

    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1))
    const [url, options] = posts(fetchMock)[0]
    expect(String(url)).toContain('/staff/appointments/a1/move')
    expect(JSON.parse(options.body)).toEqual({
      target: { barber_id: 'demo-1', date: DAY, time: '09:30' },
      expected: { barber_id: 'demo-1', date: DAY, time: '10:00' },
    })
    expect(await screen.findByText('Moved, the customer gets an email.')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Confirm the move' })).toBeNull()
    expect(screen.getByRole('button', { name: /^09:30–10:00, Ana Test/ })).toBeInTheDocument()
  })

  it('shows the drag hint until the first successful move, and the notice fades by itself', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    mount([booking()], { move: () => jsonResponse(200, booking({ time: '09:30', end_time: '10:00' })) })
    dragMouse(await screen.findByRole('button', { name: /Ana Test/ }), '09:30')
    expect(screen.getByText('Drag a booking to move it. On a phone, touch and hold it first.')).toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'Save' }))

    const notice = await screen.findByText('Moved, the customer gets an email.')
    expect(notice.closest('[aria-live]')).toHaveAttribute('aria-live', 'polite')
    expect(screen.queryByText('Drag a booking to move it. On a phone, touch and hold it first.')).toBeNull()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4500)
    })
    expect(screen.queryByText('Moved, the customer gets an email.')).toBeNull()
  })

  it('says only "Moved." when the customer has no email address', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    mount([booking({ customer_email: null })], {
      move: () => jsonResponse(200, booking({ customer_email: null, time: '09:30', end_time: '10:00' })),
    })
    dragMouse(await screen.findByRole('button', { name: /Ana Test/ }), '09:30')
    await user.click(await screen.findByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Moved.')).toBeInTheDocument()
  })

  it('Cancel puts the booking back and sends nothing', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const fetchMock = mount([booking()])
    dragMouse(await screen.findByRole('button', { name: /Ana Test/ }), '09:30')

    await user.click(await screen.findByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('group', { name: 'Confirm the move' })).toBeNull()
    expect(screen.queryByTestId('drag-ghost')).toBeNull()
    expect(screen.getByRole('button', { name: /^10:00–10:30, Ana Test/ })).toBeInTheDocument()
    expect(posts(fetchMock)).toHaveLength(0)
  })

  it('reloads and explains when the server answers 409', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const fetchMock = mount([booking()], { move: () => jsonResponse(409, { detail: 'taken' }) })
    dragMouse(await screen.findByRole('button', { name: /Ana Test/ }), '09:30')
    const before = listCalls(fetchMock).length

    await user.click(await screen.findByRole('button', { name: 'Save' }))

    expect(await screen.findByText(/Something changed in the meantime/)).toBeInTheDocument()
    await waitFor(() => expect(listCalls(fetchMock).length).toBeGreaterThan(before))
    expect(screen.queryByRole('group', { name: 'Confirm the move' })).toBeNull()
    expect(screen.queryByText('taken')).toBeNull()
  })

  it('explains a move limit and puts the booking back', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    mount([booking()], { move: () => jsonResponse(429, { detail: 'move_limit_reached' }) })
    dragMouse(await screen.findByRole('button', { name: /Ana Test/ }), '09:30')

    await user.click(await screen.findByRole('button', { name: 'Save' }))

    expect(await screen.findByText('This booking was moved too many times in the last hour. Try later or call the customer.')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Confirm the move' })).toBeNull()
    expect(screen.queryByTestId('drag-ghost')).toBeNull()
  })

  it('keeps the bar open for a retry when there is no connection', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    let fail = true
    const fetchMock = mount([booking()], {
      move: () => {
        if (fail) return Promise.reject(new TypeError('offline'))
        return jsonResponse(200, booking({ time: '09:30', end_time: '10:00' }))
      },
    })
    dragMouse(await screen.findByRole('button', { name: /Ana Test/ }), '09:30')

    await user.click(await screen.findByRole('button', { name: 'Save' }))
    expect(await screen.findByText(/No connection to the server/)).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Confirm the move' })).toBeInTheDocument()

    fail = false
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Confirm the move' })).toBeNull())
    expect(posts(fetchMock)).toHaveLength(2)
  })

  it('stops polling while a move waits for Save', async () => {
    const fetchMock = mount([booking()])
    dragMouse(await screen.findByRole('button', { name: /Ana Test/ }), '09:30')
    await screen.findByRole('group', { name: 'Confirm the move' })
    const before = listCalls(fetchMock).length

    await act(async () => {
      await vi.advanceTimersByTimeAsync(130_000)
    })

    expect(listCalls(fetchMock)).toHaveLength(before)
  })

  it('refuses an occupied place with a reason, and snaps back on release', async () => {
    const fetchMock = mount([booking(), booking({ id: 'b', time: '11:00', end_time: '11:30', customer_name: 'Other' })])
    const block = await screen.findByRole('button', { name: /Ana Test/ })

    dragMouse(block, '10:45', 0, { release: false })
    const ghost = screen.getByTestId('drag-ghost')
    expect(ghost).toHaveAttribute('data-refused', 'true')
    expect(ghost).toHaveTextContent('That time is taken')

    pointer('pointerup', block, { ...mouse, clientX: xOf(0), clientY: yOf('10:45') + 10 })
    expect(screen.queryByTestId('drag-ghost')).toBeNull()
    expect(screen.queryByRole('group', { name: 'Confirm the move' })).toBeNull()
    expect(posts(fetchMock)).toHaveLength(0)
  })

  it('snaps to 5 minutes', async () => {
    mount([booking()])
    const block = await screen.findByRole('button', { name: /Ana Test/ })
    const top = parseFloat(block.style.top) + COLUMN_TOP
    pointer('pointerdown', block, { ...mouse, clientX: xOf(0), clientY: top + 10 })
    pointer('pointermove', block, { ...mouse, clientX: xOf(0), clientY: top + 20 })
    pointer('pointermove', block, { ...mouse, clientX: xOf(0), clientY: yOf('13:00') + 10 + 3 }) // 1.5 minutes past
    expect(screen.getByTestId('drag-ghost')).toHaveTextContent('13:00')
    pointer('pointermove', block, { ...mouse, clientX: xOf(0), clientY: yOf('13:00') + 10 + 5 }) // 2.5 minutes past
    expect(screen.getByTestId('drag-ghost')).toHaveTextContent('13:05')
    pointer('pointerup', block, { ...mouse, clientX: xOf(0), clientY: yOf('13:00') + 10 + 5 })
  })

  it('a barber cannot drop into a colleague\'s column', async () => {
    const fetchMock = mount([booking()])
    const block = await screen.findByRole('button', { name: /Ana Test/ })

    dragMouse(block, '10:00', 1, { release: false })
    expect(screen.getByTestId('drag-ghost')).toHaveTextContent('You can only move your own bookings, within your column')
    pointer('pointerup', block, { ...mouse, clientX: xOf(1), clientY: yOf('10:00') + 10 })

    expect(screen.queryByRole('group', { name: 'Confirm the move' })).toBeNull()
    expect(posts(fetchMock)).toHaveLength(0)
  })

  it('an admin can move a booking to a barber who offers the service', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const fetchMock = mount([booking()], {
      account: adminAccount,
      move: () => jsonResponse(200, booking({ barber_id: 'demo-2', barber_name: 'Boss' })),
    })
    const block = await screen.findByRole('button', { name: /Ana Test/ })
    await waitFor(() => expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('/barbers/demo-2/services'))).toBe(true))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50)
    })

    dragMouse(block, '10:00', 1)

    const bar = await screen.findByRole('group', { name: 'Confirm the move' })
    expect(within(bar).getByText('Move to 10:00, Boss?')).toBeInTheDocument()
    await user.click(within(bar).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1))
    expect(JSON.parse(posts(fetchMock)[0][1].body).target.barber_id).toBe('demo-2')
  })

  it('touch: a hold picks the booking up, moving first means scrolling, a quick release is a tap', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    mount([booking()])
    const block = await screen.findByRole('button', { name: /Ana Test/ })
    const y = parseFloat(block.style.top) + COLUMN_TOP + 10

    // moving before the hold is over: the finger scrolls
    pointer('pointerdown', block, { ...touch, clientX: xOf(0), clientY: y })
    pointer('pointermove', block, { ...touch, clientX: xOf(0), clientY: y + 20 })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400)
    })
    expect(screen.queryByTestId('drag-ghost')).toBeNull()
    pointer('pointerup', block, { ...touch, clientX: xOf(0), clientY: y + 20 })

    // holding still for 350 ms picks it up
    pointer('pointerdown', block, { ...touch, clientX: xOf(0), clientY: y })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(360)
    })
    expect(screen.getByTestId('drag-ghost')).toBeInTheDocument()
    pointer('pointermove', block, { ...touch, clientX: xOf(0), clientY: yOf('09:30') + 10 })
    expect(screen.getByTestId('drag-ghost')).toHaveTextContent('09:30')
    pointer('pointerup', block, { ...touch, clientX: xOf(0), clientY: yOf('09:30') + 10 })
    await screen.findByRole('group', { name: 'Confirm the move' })
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    // a short press is a tap and opens the sheet (the click right after a drag is swallowed)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500)
    })
    pointer('pointerdown', block, { ...touch, clientX: xOf(0), clientY: y })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100)
    })
    pointer('pointerup', block, { ...touch, clientX: xOf(0), clientY: y })
    await user.click(block)
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('pointercancel aborts a drag', async () => {
    mount([booking()])
    const block = await screen.findByRole('button', { name: /Ana Test/ })
    dragMouse(block, '09:30', 0, { release: false })
    expect(screen.getByTestId('drag-ghost')).toBeInTheDocument()

    pointer('pointercancel', block, { ...mouse, clientX: xOf(0), clientY: yOf('09:30') })

    expect(screen.queryByTestId('drag-ghost')).toBeNull()
    expect(screen.queryByRole('group', { name: 'Confirm the move' })).toBeNull()
  })

  it('prevents the page from scrolling under a held booking, and only then', async () => {
    mount([booking()])
    const block = await screen.findByRole('button', { name: /Ana Test/ })
    const move = () => {
      const event = new Event('touchmove', { bubbles: true, cancelable: true })
      act(() => {
        window.dispatchEvent(event)
      })
      return event.defaultPrevented
    }

    pointer('pointerdown', block, { ...mouse, clientX: xOf(0), clientY: yOf('10:00') + 10 })
    expect(move()).toBe(false)
    pointer('pointermove', block, { ...mouse, clientX: xOf(0) + 20, clientY: yOf('10:00') + 10 })
    expect(move()).toBe(true)
    pointer('pointerup', block, { ...mouse, clientX: xOf(0) + 20, clientY: yOf('10:00') + 10 })
  })

  it('does not let go of past, started and foreign bookings', async () => {
    mount([
      booking({ id: 'old', date: '2026-12-02', time: '09:00', end_time: '09:30', customer_name: 'Early' }),
      booking({ id: 'foreign', barber_id: 'demo-2', barber_name: 'Boss', time: '12:00', end_time: '12:30', customer_name: 'Foreign' }),
      booking({ id: 'done', status: 'completed', time: '13:00', end_time: '13:30', customer_name: 'Done' }),
      booking({ id: 'ok', time: '14:00', end_time: '14:30', customer_name: 'Movable' }),
    ])

    for (const name of [/Early/, /Foreign/, /Done/]) {
      expect(await screen.findByRole('button', { name })).toHaveAttribute('data-draggable', 'false')
    }
    expect(screen.getByRole('button', { name: /Movable/ })).toHaveAttribute('data-draggable', 'true')
    expect(screen.getByRole('button', { name: /Movable/ })).toHaveClass('select-none')
    const foreign = screen.getByRole('button', { name: /Foreign/ })
    pointer('pointerdown', foreign, { ...mouse, clientX: xOf(1), clientY: yOf('12:00') + 10 })
    pointer('pointermove', foreign, { ...mouse, clientX: xOf(1) + 30, clientY: yOf('12:00') + 40 })
    expect(screen.queryByTestId('drag-ghost')).toBeNull()
    pointer('pointerup', foreign, { ...mouse, clientX: xOf(1) + 30, clientY: yOf('12:00') + 40 })
  })
})
