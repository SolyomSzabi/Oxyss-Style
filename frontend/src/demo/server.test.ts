import { beforeEach, describe, expect, it } from 'vitest'

import type { Account, Appointment, BookingConfirmation, Service, Slot } from '../api/types.ts'
import { addDays, shopToday } from '../lib/dates.ts'
import { weekdayOf } from '../lib/timeline.js'
import { type DemoData, makeDemoData } from './data.ts'
import { answer } from './server.ts'

const OWNER: Account = { username: 'kata', barber_id: 'kata', barber_name: 'Kata', is_admin: true }
const ALEX: Account = { username: 'alex', barber_id: 'alex', barber_name: 'Alex', is_admin: false }

let data: DemoData
beforeEach(() => {
  data = makeDemoData()
})

// A working day after the made-up appointments end, so it is empty.
let day = addDays(shopToday(), 20)
while (weekdayOf(day) === 6) day = addDays(day, 1)

const booking = (time: string) => ({
  barber_id: 'alex',
  service_ids: ['men-cut'],
  date: day,
  time,
  customer_name: 'Próba Vendég',
  customer_phone: '+40700009999',
  customer_email: 'vendeg@example.com',
  lang: 'hu',
})
const book = (time: string) => answer(data, null, '/appointments', { method: 'POST', body: booking(time) })
const dayOf = (account: Account) =>
  answer(data, account, `/staff/appointments?from=${day}&to=${day}`, {}).data as Appointment[]

describe('the demo server', () => {
  it('shows a customer’s booking to the staff, and its time as taken', () => {
    const { status, data: confirmed } = book('10:00')
    expect(status).toBe(200)
    expect(confirmed).not.toHaveProperty('customer_phone')
    expect(dayOf(OWNER)).toMatchObject([{ customer_name: 'Próba Vendég', time: '10:00', end_time: '10:30' }])

    const { slots } = answer(data, null, `/barbers/alex/slots?service_id=men-cut&date=${day}`, {}).data as { slots: Slot[] }
    const free = (time: string) => slots.find((s) => s.time === time)?.available
    expect([free('09:30'), free('09:45'), free('10:15'), free('10:30')]).toEqual([true, false, false, true])
    expect(book('10:15').status).toBe(409)
  })

  it('moves a booking only for those who may', () => {
    const { id } = book('10:00').data as BookingConfirmation
    const move = (account: Account, barber_id: string, time: string) =>
      answer(data, account, `/staff/appointments/${id}/move`, {
        method: 'POST',
        body: {
          target: { barber_id, date: day, time },
          expected: { barber_id: 'alex', date: day, time: '10:00' },
        },
      }).status

    expect(move(ALEX, 'kata', '11:00')).toBe(403)
    expect(move(OWNER, 'kata', '11:00')).toBe(200)
    expect(move(OWNER, 'kata', '12:00')).toBe(409) // no longer where it was
    expect(dayOf(ALEX)).toMatchObject([{ barber_id: 'kata', time: '11:00' }])
  })

  it('lets a stylist book for a colleague, but not for a customer who is not signed in', () => {
    const post = (account: Account | null) =>
      answer(data, account, '/staff/appointments', { method: 'POST', body: { ...booking('10:00'), barber_id: 'kata' } }).status
    expect(post(null)).toBe(401)
    expect(post(ALEX)).toBe(200)
    expect(dayOf(ALEX)).toMatchObject([{ barber_id: 'kata', time: '10:00' }])
  })

  it('keeps the staff side for those signed in, and the admin side for the owner', () => {
    expect(answer(data, null, '/staff/blocks', {}).status).toBe(401)
    expect(answer(data, ALEX, '/staff/services', {}).status).toBe(403)
    expect(answer(data, OWNER, '/staff/services', {}).status).toBe(200)
  })

  it('closes a blocked day and drops a removed service', () => {
    const block = { start_date: day, end_date: day, barber_id: 'alex' }
    expect(answer(data, ALEX, '/staff/blocks', { method: 'POST', body: block }).status).toBe(200)
    expect(book('10:00').status).toBe(409)

    answer(data, ALEX, '/staff/barbers/alex/offers/beard', { method: 'DELETE' })
    const services = answer(data, null, '/barbers/alex/services', {}).data as Service[]
    expect(services.map((s) => s.id)).toEqual(['men-cut', 'kids-cut'])
  })

  it('starts with days that have no overlapping appointments', () => {
    const taken = data.appointments.filter((a) => a.status !== 'cancelled')
    for (const a of taken) {
      const clash = taken.find(
        (b) => b.id !== a.id && b.barber_id === a.barber_id && b.date === a.date && a.time < b.end_time && b.time < a.end_time,
      )
      expect(clash).toBeUndefined()
    }
  })
})
