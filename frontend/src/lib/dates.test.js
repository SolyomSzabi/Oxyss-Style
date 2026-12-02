import { describe, expect, it } from 'vitest'

import { addDays, shopNowTime, shopToday } from './dates.js'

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
})
