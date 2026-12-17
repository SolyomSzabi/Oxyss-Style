import { describe, expect, it } from 'vitest'

import { allowedActions, shorterDurations } from './appointmentRules.js'

const mine = { barber_id: 'amy', is_admin: false }
const admin = { barber_id: 'root', is_admin: true }
const appt = (overrides = {}) => ({
  barber_id: 'amy',
  status: 'confirmed',
  date: '2026-12-02',
  time: '10:00',
  duration_minutes: 30,
  ...overrides,
})
const before = { date: '2026-12-02', time: '09:59' }
const at = { date: '2026-12-02', time: '10:00' }
const later = { date: '2026-12-03', time: '08:00' }

describe('allowedActions', () => {
  it('pending: confirm, shorten, cancel (never complete)', () => {
    expect(allowedActions(appt({ status: 'pending' }), mine, later)).toEqual(['confirm', 'shorten', 'cancel'])
  })

  it('confirmed: complete and no-show only once it has started', () => {
    expect(allowedActions(appt(), mine, before)).toEqual(['shorten', 'cancel'])
    expect(allowedActions(appt(), mine, at)).toEqual(['complete', 'no_show', 'shorten', 'cancel'])
    expect(allowedActions(appt(), mine, later)).toContain('no_show')
  })

  it('completed: only a no-show can still be noted', () => {
    expect(allowedActions(appt({ status: 'completed' }), mine, later)).toEqual(['no_show'])
  })

  it('no-show: can only be taken back', () => {
    expect(allowedActions(appt({ status: 'no_show' }), mine, later)).toEqual(['came'])
    expect(allowedActions(appt({ status: 'no_show', barber_id: 'bob' }), mine, later)).toEqual([])
  })

  it('cancelled appointments have no actions', () => {
    expect(allowedActions(appt({ status: 'cancelled' }), mine, later)).toEqual([])
  })

  it('nothing for a colleague, everything for an admin', () => {
    expect(allowedActions(appt({ barber_id: 'bob' }), mine, later)).toEqual([])
    expect(allowedActions(appt({ barber_id: 'bob' }), admin, later)).toContain('cancel')
    expect(allowedActions(appt(), null, later)).toEqual([])
  })

  it('does not offer shortening below the minimum', () => {
    expect(allowedActions(appt({ duration_minutes: 15 }), mine, before)).toEqual(['cancel'])
  })
})

describe('shorterDurations', () => {
  it('goes from 15 minutes to five below the current duration', () => {
    expect(shorterDurations(appt({ duration_minutes: 40 }))).toEqual([15, 20, 25, 30, 35])
    expect(shorterDurations(appt({ duration_minutes: 20 }))).toEqual([15])
  })

  it('is empty at 15 minutes or for finished appointments', () => {
    expect(shorterDurations(appt({ duration_minutes: 15 }))).toEqual([])
    expect(shorterDurations(appt({ status: 'completed' }))).toEqual([])
  })
})
