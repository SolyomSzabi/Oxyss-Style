import { describe, expect, it } from 'vitest'

import { afterHoursAllowed, canDrag, canDrop, dropTargets, hasStarted, isPast, offersAll } from './moveRules.js'

const MONDAY = '2026-12-07'
const mine = { barber_id: 'amy', is_admin: false }
const admin = { barber_id: 'boss', is_admin: true }
const now = { date: '2026-12-02', time: '08:00' }

const appt = (overrides = {}) => ({
  id: 'a1',
  barber_id: 'amy',
  service_id: 'cut',
  status: 'confirmed',
  date: MONDAY,
  time: '10:00',
  end_time: '10:30',
  duration_minutes: 30,
  after_hours: false,
  ...overrides,
})

const services = [
  { id: 'cut', category: 'men', after_hours_price: 120 },
  { id: 'color', category: 'women', after_hours_price: null },
]

const ctx = (overrides = {}) => ({
  account: mine,
  now,
  appointments: [],
  breaks: [],
  blocks: [],
  services,
  offers: { amy: new Set(['cut', 'color']), bob: new Set(['cut']), boss: new Set() },
  activeBarbers: new Set(['amy', 'bob', 'boss']),
  ...overrides,
})

const at = (barberId, time, date = MONDAY) => {
  const [h, m] = time.split(':').map(Number)
  return { barberId, date, minute: h * 60 + m }
}

describe('canDrag', () => {
  it('allows open, not started appointments of the own barber', () => {
    expect(canDrag(appt(), mine, now)).toBe(true)
    expect(canDrag(appt({ status: 'pending' }), mine, now)).toBe(true)
  })

  it('refuses colleagues (except for admins), finished and started ones', () => {
    expect(canDrag(appt({ barber_id: 'bob' }), mine, now)).toBe(false)
    expect(canDrag(appt({ barber_id: 'bob' }), admin, now)).toBe(true)
    for (const status of ['completed', 'cancelled', 'no_show']) {
      expect(canDrag(appt({ status }), mine, now)).toBe(false)
    }
    expect(canDrag(appt({ date: '2026-12-02', time: '08:00' }), mine, now)).toBe(false)
    expect(canDrag(appt({ date: '2026-12-02', time: '08:05' }), mine, now)).toBe(true)
    expect(canDrag(appt(), null, now)).toBe(false)
  })
})

describe('hasStarted / isPast', () => {
  it('compare against the shop-local now', () => {
    const a = appt({ date: '2026-12-02', time: '07:30', end_time: '08:00' })
    expect(hasStarted(a, now)).toBe(true)
    expect(isPast(a, now)).toBe(true)
    expect(isPast(appt({ date: '2026-12-02', time: '07:45', end_time: '08:15' }), now)).toBe(false)
  })
})

describe('canDrop', () => {
  it('accepts a free place, also on a 5-minute start', () => {
    expect(canDrop(appt(), at('amy', '09:30'), ctx())).toEqual({ ok: true })
    expect(canDrop(appt(), at('amy', '10:05'), ctx())).toEqual({ ok: true })
  })

  it('ignores the booking itself but not others, and touching is fine', () => {
    const others = [appt({ id: 'a2', time: '11:00', end_time: '11:30' }), appt({ id: 'a3', status: 'cancelled', time: '12:00', end_time: '12:30' })]
    const c = ctx({ appointments: [appt(), ...others] })
    expect(canDrop(appt(), at('amy', '10:15'), c).ok).toBe(true)
    expect(canDrop(appt(), at('amy', '10:30'), c).ok).toBe(true) // ends when 11:00 starts
    expect(canDrop(appt(), at('amy', '10:35'), c)).toEqual({ ok: false, reason: 'notFree' })
    expect(canDrop(appt(), at('amy', '12:00'), c).ok).toBe(true) // cancelled does not count
    expect(canDrop(appt(), at('amy', '12:00'), ctx({ appointments: [{ ...others[1], status: 'no_show' }] }))).toEqual({
      ok: false,
      reason: 'notFree',
    })
  })

  it('only admins may use another barbers column, only if offered and active', () => {
    expect(canDrop(appt(), at('bob', '10:00'), ctx())).toEqual({ ok: false, reason: 'notYourColumn' })
    const asAdmin = ctx({ account: admin })
    expect(canDrop(appt(), at('bob', '10:00'), asAdmin).ok).toBe(true)
    expect(canDrop(appt({ service_id: 'color' }), at('bob', '10:00'), asAdmin)).toEqual({ ok: false, reason: 'notOffered' })
    expect(canDrop(appt(), at('boss', '10:00'), asAdmin)).toEqual({ ok: false, reason: 'notOffered' })
    expect(canDrop(appt(), at('bob', '10:00'), { ...asAdmin, activeBarbers: new Set(['amy']) })).toEqual({ ok: false, reason: 'notOffered' })
    expect(canDrop(appt(), at('bob', '10:00'), { ...asAdmin, offers: undefined })).toEqual({ ok: false, reason: 'notOffered' })
  })

  it('refuses the past', () => {
    const c = ctx({ now: { date: MONDAY, time: '10:05' } })
    expect(canDrop(appt({ time: '14:00' }), at('amy', '10:05'), c)).toEqual({ ok: false, reason: 'past' })
    expect(canDrop(appt({ time: '14:00' }), at('amy', '10:10'), c).ok).toBe(true)
  })

  it('knows the opening hours and the after-hours window', () => {
    const c = ctx()
    expect(canDrop(appt(), at('amy', '08:55'), c)).toEqual({ ok: false, reason: 'outsideHours' })
    expect(canDrop(appt(), at('amy', '18:30'), c).ok).toBe(true)
    expect(canDrop(appt(), at('amy', '19:40'), c).ok).toBe(true) // cut has an after-hours price
    expect(canDrop(appt(), at('amy', '20:30'), c).ok).toBe(true)
    expect(canDrop(appt(), at('amy', '20:35'), c)).toEqual({ ok: false, reason: 'outsideHours' })
    const color = appt({ service_id: 'color', duration_minutes: 60, end_time: '11:00' })
    expect(canDrop(color, at('amy', '18:30'), c)).toEqual({ ok: false, reason: 'outsideHours' })
    expect(canDrop(color, at('amy', '18:00'), c).ok).toBe(true)
    expect(canDrop(appt(), at('amy', '10:00', '2026-12-13'), c)).toEqual({ ok: false, reason: 'outsideHours' }) // Sunday
    expect(canDrop(appt(), at('amy', '14:30', '2026-12-12'), c).ok).toBe(true) // Saturday after hours
    expect(canDrop(appt(), at('amy', '14:35', '2026-12-12'), c).ok).toBe(false)
  })

  it('refuses breaks and blocks, but only those that apply', () => {
    const brk = { barber_id: 'amy', date: MONDAY, start_time: '12:00', end_time: '13:00', title: 'Lunch' }
    expect(canDrop(appt(), at('amy', '12:30'), ctx({ breaks: [brk] }))).toEqual({ ok: false, reason: 'break' })
    expect(canDrop(appt(), at('amy', '13:00'), ctx({ breaks: [brk] })).ok).toBe(true)
    expect(canDrop(appt(), at('amy', '12:30'), ctx({ breaks: [{ ...brk, barber_id: 'bob' }] })).ok).toBe(true)

    const block = (overrides) => ({ start_date: MONDAY, end_date: MONDAY, barber_id: null, service_id: null, category: null, ...overrides })
    expect(canDrop(appt(), at('amy', '10:00'), ctx({ blocks: [block({})] }))).toEqual({ ok: false, reason: 'blocked' })
    expect(canDrop(appt(), at('amy', '10:00'), ctx({ blocks: [block({ barber_id: 'amy' })] })).ok).toBe(false)
    expect(canDrop(appt(), at('amy', '10:00'), ctx({ blocks: [block({ barber_id: 'bob' })] })).ok).toBe(true)
    expect(canDrop(appt(), at('amy', '10:00'), ctx({ blocks: [block({ category: 'men' })] })).reason).toBe('blocked')
    expect(canDrop(appt(), at('amy', '10:00'), ctx({ blocks: [block({ category: 'women' })] })).ok).toBe(true)
    expect(canDrop(appt(), at('amy', '10:00'), ctx({ blocks: [block({ service_id: 'color' })] })).ok).toBe(true)
  })
})

describe('dropTargets', () => {
  it('is the own column for a barber and the offering barbers for an admin', () => {
    const c = ctx()
    expect(dropTargets(appt(), c)).toEqual(['amy'])
    expect(dropTargets(appt({ barber_id: 'bob' }), c)).toEqual([])
    expect(dropTargets(appt(), { ...c, account: admin }).sort()).toEqual(['amy', 'bob'])
    expect(dropTargets(appt({ service_id: 'color' }), { ...c, account: admin })).toEqual(['amy'])
  })
})

describe('bundles', () => {
  const bundle = (overrides = {}) =>
    appt({ service_ids: ['cut', 'color'], duration_minutes: 90, end_time: '11:30', ...overrides })

  it('moves to a colleague only if they offer every service', () => {
    const asAdmin = ctx({ account: admin })
    expect(canDrop(bundle(), at('bob', '10:00'), asAdmin)).toEqual({ ok: false, reason: 'notOffered' })
    expect(dropTargets(bundle(), asAdmin)).toEqual(['amy'])
    const bobDoesBoth = { ...asAdmin, offers: { ...asAdmin.offers, bob: new Set(['cut', 'color']) } }
    expect(canDrop(bundle(), at('bob', '10:00'), bobDoesBoth).ok).toBe(true)
    expect(offersAll(bobDoesBoth.offers, 'bob', bundle())).toBe(true)
  })

  it('runs after hours only if every service allows it', () => {
    expect(afterHoursAllowed(bundle(), services)).toBe(false)
    expect(afterHoursAllowed(appt(), services)).toBe(true)
    expect(afterHoursAllowed(bundle({ after_hours: true }), [])).toBe(true) // unknown: as booked
    expect(canDrop(bundle(), at('amy', '17:30'), ctx()).ok).toBe(true)
    expect(canDrop(bundle(), at('amy', '18:00'), ctx())).toEqual({ ok: false, reason: 'outsideHours' })
  })

  it('a block on any of its services refuses it', () => {
    const block = { start_date: MONDAY, end_date: MONDAY, barber_id: null, service_id: 'color', category: null }
    expect(canDrop(bundle(), at('amy', '13:00'), ctx({ blocks: [block] }))).toEqual({ ok: false, reason: 'blocked' })
    expect(canDrop(appt(), at('amy', '13:00'), ctx({ blocks: [block] })).ok).toBe(true)
  })
})
