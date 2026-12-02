import { describe, expect, it } from 'vitest'

import {
  assignLanes,
  blocksFor,
  columnZones,
  dayRange,
  minuteToPx,
  PX_PER_MIN,
  pxToMinute,
  snap,
  startTimes,
  toMinutes,
  toTime,
} from './timeline.js'

const MONDAY = '2026-12-07'
const SATURDAY = '2026-12-12'
const SUNDAY = '2026-12-13'

describe('toMinutes / toTime', () => {
  it('converts both ways', () => {
    expect(toMinutes('09:05')).toBe(545)
    expect(toTime(545)).toBe('09:05')
    expect(toTime(toMinutes('20:55'))).toBe('20:55')
  })
})

describe('dayRange', () => {
  it('shows opening hours plus the after-hours window', () => {
    expect(dayRange(MONDAY)).toMatchObject({ start: 9 * 60, end: 21 * 60 })
    expect(dayRange(SATURDAY)).toMatchObject({ start: 9 * 60, end: 15 * 60 })
  })

  it('has a default grid on a closed day', () => {
    const range = dayRange(SUNDAY)
    expect(range).toMatchObject({ start: 9 * 60, end: 19 * 60, hours: null })
  })

  it('stretches to whole hours around bookings outside the usual span', () => {
    const range = dayRange(MONDAY, [
      { time: '07:45', end_time: '08:15' },
      { time: '20:30', end_time: '21:20' },
    ])
    expect(range).toMatchObject({ start: 7 * 60, end: 22 * 60 })
    expect(dayRange(SUNDAY, [{ time: '10:00', end_time: '20:10' }]).end).toBe(21 * 60)
  })
})

describe('minute and pixel conversion', () => {
  it('uses 2 px per minute and round-trips', () => {
    expect(PX_PER_MIN).toBe(2)
    expect(minuteToPx(10 * 60, 9 * 60)).toBe(120)
    for (const minute of [540, 545, 600, 1234, 1259]) {
      expect(pxToMinute(minuteToPx(minute, 540), 540)).toBe(minute)
    }
  })
})

describe('snap', () => {
  it('rounds to the nearest 5 minutes', () => {
    expect(snap(602)).toBe(600)
    expect(snap(603)).toBe(605)
    expect(snap(607.4)).toBe(605)
    expect(snap(607.6)).toBe(610)
    expect(snap(600)).toBe(600)
  })
})

describe('assignLanes', () => {
  const item = (id, start, end) => ({ id, start, end })
  const lanes = (items) => Object.fromEntries(assignLanes(items).map((e) => [e.item.id, [e.lane, e.lanes]]))

  it('gives separate and touching items the full width', () => {
    expect(lanes([item('a', 600, 630), item('b', 630, 660), item('c', 700, 730)])).toEqual({
      a: [0, 1],
      b: [0, 1],
      c: [0, 1],
    })
  })

  it('puts overlapping items side by side', () => {
    expect(lanes([item('a', 600, 660), item('b', 630, 690)])).toEqual({ a: [0, 2], b: [1, 2] })
  })

  it('reuses a free lane and shares the cluster width', () => {
    expect(lanes([item('a', 600, 700), item('b', 610, 640), item('c', 650, 680), item('d', 800, 830)])).toEqual({
      a: [0, 2],
      b: [1, 2],
      c: [1, 2],
      d: [0, 1],
    })
  })

  it('is independent of the input order', () => {
    const forward = lanes([item('a', 600, 660), item('b', 630, 690)])
    expect(lanes([item('b', 630, 690), item('a', 600, 660)])).toEqual(forward)
  })
})

describe('blocksFor', () => {
  const shop = { id: 's', start_date: MONDAY, end_date: MONDAY, barber_id: null, service_id: null, category: null, reason: 'Holiday' }
  const amy = { id: 'b', start_date: MONDAY, end_date: '2026-12-09', barber_id: 'amy', service_id: null, category: null, reason: null }
  const women = { id: 'w', start_date: MONDAY, end_date: MONDAY, barber_id: null, service_id: null, category: 'women', reason: null }

  it('finds whole-day blocks for the shop or the barber, and hints for the rest', () => {
    expect(blocksFor(MONDAY, 'bob', [shop, amy, women])).toEqual({ wholeDay: shop, hints: [women] })
    expect(blocksFor(MONDAY, 'amy', [amy]).wholeDay).toBe(amy)
    expect(blocksFor('2026-12-10', 'amy', [amy, shop]).wholeDay).toBeNull()
    expect(blocksFor(MONDAY, 'bob', [amy]).wholeDay).toBeNull()
  })
})

describe('columnZones', () => {
  const brk = { id: 'k', barber_id: 'amy', date: MONDAY, start_time: '12:00', end_time: '13:00', title: 'Lunch' }

  it('shades the after-hours window and shows breaks of that barber and day only', () => {
    const range = dayRange(MONDAY)
    const zones = columnZones({ date: MONDAY, barberId: 'amy', range, breaks: [brk, { ...brk, barber_id: 'bob' }, { ...brk, date: '2026-12-08' }] })
    expect(zones).toEqual([
      { kind: 'afterHours', start: 19 * 60, end: 21 * 60 },
      { kind: 'break', start: 12 * 60, end: 13 * 60, title: 'Lunch' },
    ])
  })

  it('marks time outside the hours as closed when the grid is stretched', () => {
    const range = dayRange(MONDAY, [{ time: '07:00', end_time: '07:30' }, { time: '21:00', end_time: '22:00' }])
    const zones = columnZones({ date: MONDAY, barberId: 'amy', range })
    expect(zones).toContainEqual({ kind: 'closed', start: 7 * 60, end: 9 * 60 })
    expect(zones).toContainEqual({ kind: 'closed', start: 21 * 60, end: 22 * 60 })
  })

  it('closes the whole column on a closed day and on a blocked day', () => {
    const closed = columnZones({ date: SUNDAY, barberId: 'amy', range: dayRange(SUNDAY) })
    expect(closed).toEqual([{ kind: 'closed', start: 9 * 60, end: 19 * 60 }])

    const block = { start_date: MONDAY, end_date: MONDAY, barber_id: 'amy', service_id: null, category: null, reason: 'Vacation' }
    const range = dayRange(MONDAY)
    const zones = columnZones({ date: MONDAY, barberId: 'amy', range, blocks: [block] })
    expect(zones).toContainEqual({ kind: 'block', start: range.start, end: range.end, scope: 'barber', reason: 'Vacation' })
    expect(columnZones({ date: MONDAY, barberId: 'bob', range, blocks: [block] }).some((z) => z.kind === 'block')).toBe(false)
  })
})

describe('startTimes', () => {
  it('lists every 5 minutes from opening to the last start that still fits', () => {
    const times = startTimes(MONDAY, 30, false)
    expect(times[0]).toBe('09:00')
    expect(times[1]).toBe('09:05')
    expect(times.at(-1)).toBe('18:30')
    expect(times).toHaveLength(115)
  })

  it('goes on into the after-hours window when the service has an after-hours price', () => {
    expect(startTimes(MONDAY, 30, true).at(-1)).toBe('20:30')
    expect(startTimes(SATURDAY, 60, true).at(-1)).toBe('14:00')
    expect(startTimes(SATURDAY, 60, false).at(-1)).toBe('12:00')
  })

  it('is empty on a closed day', () => {
    expect(startTimes(SUNDAY, 30, true)).toEqual([])
  })
})
