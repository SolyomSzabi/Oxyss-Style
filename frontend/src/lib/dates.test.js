import { describe, expect, it } from 'vitest'

import { addDays, isIsoDate, shopNowTime, shopToday, weekDays, weekStart } from './dates.js'

describe('dates', () => {
  it('adds days across month ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('reads the shop-local day and time (Europe/Bucharest)', () => {
    const lateUtc = new Date('2026-12-02T22:30:00Z') // 00:30 next day in Bucharest (UTC+2)
    expect(shopToday(lateUtc)).toBe('2026-12-03')
    expect(shopNowTime(lateUtc)).toBe('00:30')
  })

  it('finds the Monday-to-Sunday week of a date', () => {
    expect(weekStart('2026-12-02')).toBe('2026-11-30') // a Wednesday
    expect(weekStart('2026-11-30')).toBe('2026-11-30')
    expect(weekStart('2026-12-06')).toBe('2026-11-30') // Sunday
    expect(weekDays('2026-12-02')).toHaveLength(7)
    expect(weekDays('2026-12-02')[6]).toBe('2026-12-06')
  })

  it('validates calendar dates', () => {
    expect(isIsoDate('2026-12-02')).toBe(true)
    expect(isIsoDate('2026-02-30')).toBe(false)
    expect(isIsoDate('2026-1-2')).toBe(false)
    expect(isIsoDate(null)).toBe(false)
  })
})
