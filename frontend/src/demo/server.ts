import type {
  Account,
  Appointment,
  BarberAdmin,
  Block,
  BlockedContact,
  BlockedContactCreate,
  BookingConfirmation,
  Break,
  MoveRequest,
  Service,
  ServiceAdmin,
  Slot,
  StaffBookingRequest,
} from '../api/types.ts'
import type { ApiOptions } from '../lib/api.ts'
import { bundleTotals } from '../lib/bundle.ts'
import { BOOKING_HORIZON_DAYS, addDays, monthGrid, shopNowTime, shopToday } from '../lib/dates.ts'
import { canDrop } from '../lib/moveRules.js'
import { blocksFor, dayHours, toMinutes, toTime } from '../lib/timeline.js'
import type { DemoData, Offer } from './data.ts'

/*
  The backend's answers for the demo, over data that lives in this tab. It follows the same
  rules as the real one (backend/app/services) closely enough to try the site out; the real
  checks, locks and limits are there.
*/
class Refused extends Error {
  readonly status: number

  constructor(status: number, detail: string) {
    super(detail)
    this.status = status
  }
}

interface Call {
  data: DemoData
  params: string[]
  query: URLSearchParams
  body: unknown
  account: Account | null
}

const BUSY = ['pending', 'confirmed', 'completed', 'no_show']
const NEXT_STATUS: Partial<Record<Appointment['status'], Appointment['status'][]>> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['completed', 'no_show', 'cancelled'],
  completed: ['no_show'],
  no_show: ['completed'],
}
const SLOT_STEP = 15

const bySortOrder = (a: { sort_order: number }, b: { sort_order: number }) => a.sort_order - b.sort_order
const byStart = (a: Appointment, b: Appointment) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
const newId = (data: DemoData) => `demo-${data.nextId++}`
const now = () => ({ date: shopToday(), time: shopNowTime() })

function found<T>(item: T | undefined): T {
  if (item === undefined) throw new Refused(404, 'Not found')
  return item
}

// --- who may do what ---------------------------------------------------------------

function staff({ account }: Call): Account {
  if (!account) throw new Refused(401, 'Not signed in')
  return account
}

function mustManage(call: Call, barberId: string | null | undefined) {
  const account = staff(call)
  if (!account.is_admin && account.barber_id !== barberId) throw new Refused(403, 'Not yours')
}

function admin(call: Call) {
  if (!staff(call).is_admin) throw new Refused(403, 'Admins only')
}

// --- services and free times -------------------------------------------------------

function toPublic(service: ServiceAdmin, offer?: Offer): Service {
  return {
    id: service.id,
    name: service.name,
    description: service.description,
    category: service.category,
    duration_minutes: offer?.duration_minutes ?? service.duration_minutes,
    price: offer?.price ?? service.base_price,
    after_hours_price: service.after_hours_price,
  }
}

function offeredBy(data: DemoData, barberId: string): Service[] {
  return data.services
    .filter((service) => service.active)
    .sort(bySortOrder)
    .flatMap((service) => {
      const offer = data.offers.find((o) => o.barber_id === barberId && o.service_id === service.id)
      return offer ? [toPublic(service, offer)] : []
    })
}

function bundle(data: DemoData, barberId: string, ids: string[]) {
  found(data.barbers.find((b) => b.id === barberId && b.active))
  const offered = offeredBy(data, barberId)
  const services = ids.map((id) => found(offered.find((s) => s.id === id)))
  let latePrice: number | null = 0
  for (const { after_hours_price: late } of services) {
    latePrice = latePrice === null || late == null ? null : latePrice + late
  }
  return { services, ...bundleTotals(services), latePrice }
}

function isBlocked(data: DemoData, barberId: string, services: Service[], date: string) {
  const { wholeDay, hints } = blocksFor(date, barberId, data.blocks)
  return (
    Boolean(wholeDay) ||
    hints.some((b: Block) =>
      services.some((s) => (b.service_id ?? s.id) === s.id && (b.category ?? s.category) === s.category),
    )
  )
}

/** Start and end (minutes) of everything in a barber's day, in order. */
function busyTimes(data: DemoData, barberId: string, date: string): [number, number][] {
  const onDay = (item: { barber_id: string; date: string }) => item.barber_id === barberId && item.date === date
  const times: [string, string][] = [
    ...data.appointments.filter((a) => onDay(a) && BUSY.includes(a.status)).map((a): [string, string] => [a.time, a.end_time]),
    ...data.breaks.filter(onDay).map((b): [string, string] => [b.start_time, b.end_time]),
  ]
  return times.map(([from, to]): [number, number] => [toMinutes(from), toMinutes(to)]).sort(([a], [b]) => a - b)
}

function slotsOf(data: DemoData, barberId: string, ids: string[], date: string, shortened?: number): Slot[] {
  const { services, duration: full, price, latePrice } = bundle(data, barberId, ids)
  const duration = shortened ?? full
  const hours = dayHours(date)
  const { date: today, time } = now()
  if (!hours || date < today || date > addDays(today, BOOKING_HORIZON_DAYS)) return []
  if (isBlocked(data, barberId, services, date)) return []

  const busy = busyTimes(data, barberId, date)
  const upcoming = (minute: number) => `${date} ${toTime(minute)}` > `${today} ${time}`
  const slots: Slot[] = []
  for (let start = hours.open; start + duration <= hours.close; start += SLOT_STEP) {
    const free = busy.every(([from, to]) => start >= to || start + duration <= from)
    slots.push({ time: toTime(start), available: free && upcoming(start), after_hours: false, price })
  }
  if (latePrice !== null) {
    // After closing only the first gap, so the barber does not wait around.
    let start = hours.close
    for (const [from, to] of busy) {
      if (to <= start) continue
      if (start + duration <= from) break
      start = to
    }
    if (start + duration <= hours.afterEnd && upcoming(start)) {
      slots.push({ time: toTime(start), available: true, after_hours: true, price: latePrice })
    }
  }
  return slots
}

// --- appointments -----------------------------------------------------------------

function book({ data, body }: Call, source: Appointment['source']): Appointment {
  const request = body as StaffBookingRequest
  const { services, duration: full } = bundle(data, request.barber_id, request.service_ids)
  const duration = Math.min(request.duration_minutes ?? full, full)
  const slots = slotsOf(data, request.barber_id, request.service_ids, request.date, duration)
  const slot = slots.find((s) => s.time === request.time)
  if (!slot?.available) throw new Refused(409, 'This time slot is not available')

  const joined = (lang: string) => services.map((s) => s.name[lang] ?? '').join(' + ')
  const appointment: Appointment = {
    id: newId(data),
    barber_id: request.barber_id,
    barber_name: found(data.barbers.find((b) => b.id === request.barber_id)).name,
    service_id: request.service_ids[0] ?? '',
    service_ids: request.service_ids,
    service_name: { ro: joined('ro'), hu: joined('hu'), en: joined('en') },
    date: request.date,
    time: request.time,
    end_time: toTime(toMinutes(request.time) + duration),
    duration_minutes: duration,
    price: slot.price,
    after_hours: slot.after_hours,
    status: 'confirmed',
    customer_name: request.customer_name,
    customer_phone: request.customer_phone,
    customer_email: request.customer_email ?? null,
    note: request.note ?? null,
    source,
    created_at: new Date().toISOString(),
    no_shows: 0,
    blocked: false,
  }
  data.appointments.push(appointment)
  return appointment
}

/** What the customer gets back: like the real server, without the contact details. */
function confirmation(a: Appointment): BookingConfirmation {
  return {
    id: a.id,
    barber_id: a.barber_id,
    barber_name: a.barber_name,
    service_id: a.service_id,
    service_ids: a.service_ids,
    service_name: a.service_name,
    date: a.date,
    time: a.time,
    end_time: a.end_time,
    duration_minutes: a.duration_minutes,
    price: a.price,
    after_hours: a.after_hours,
    status: a.status,
  }
}

/** The appointment as staff get it: with the customer's no-shows, and whether they are blocked. */
function withStanding(data: DemoData, a: Appointment): Appointment {
  const phone = a.customer_phone && contactValue('phone', a.customer_phone)
  const email = a.customer_email && contactValue('email', a.customer_email)
  const same = (other: Appointment) =>
    (phone && other.customer_phone && contactValue('phone', other.customer_phone) === phone) ||
    (email && other.customer_email && contactValue('email', other.customer_email) === email)
  return {
    ...a,
    no_shows: data.appointments.filter((other) => other.status === 'no_show' && same(other)).length,
    blocked: data.blocked.some((b) => b.value === (b.kind === 'phone' ? phone : email)),
  }
}

function updateAppointment(call: Call): Appointment {
  const a = found(call.data.appointments.find((item) => item.id === call.params[0]))
  const { status, duration_minutes: minutes } = call.body as Partial<Appointment>
  mustManage(call, a.barber_id)
  if (status && status !== a.status) {
    const { date, time } = now()
    const started = `${a.date} ${a.time}` <= `${date} ${time}`
    if (!NEXT_STATUS[a.status]?.includes(status)) throw new Refused(409, 'Not possible')
    if (!started && (status === 'completed' || status === 'no_show')) throw new Refused(409, 'Not started yet')
    a.status = status
  }
  if (minutes && minutes !== a.duration_minutes) {
    if (minutes > a.duration_minutes || !['pending', 'confirmed'].includes(a.status)) throw new Refused(409, 'Can only be shortened')
    a.duration_minutes = minutes
    a.end_time = toTime(toMinutes(a.time) + minutes)
  }
  return a
}

function moveAppointment(call: Call): Appointment {
  const { data, params } = call
  const { target, expected } = call.body as MoveRequest
  const a = found(data.appointments.find((item) => item.id === params[0]))
  mustManage(call, a.barber_id)
  mustManage(call, target.barber_id)
  if (a.barber_id !== expected.barber_id || a.date !== expected.date || a.time !== expected.time) {
    throw new Refused(409, 'No longer where you saw it')
  }
  const minute = toMinutes(target.time)
  const verdict = canDrop(
    a,
    { barberId: target.barber_id, date: target.date, minute },
    {
      account: staff(call),
      now: now(),
      appointments: data.appointments,
      breaks: data.breaks,
      blocks: data.blocks,
      services: data.services,
      offers: Object.fromEntries(data.barbers.map((b) => [b.id, new Set(offeredBy(data, b.id).map((s) => s.id))])),
      activeBarbers: new Set(data.barbers.filter((b) => b.active).map((b) => b.id)),
    },
  )
  if (!verdict.ok) throw new Refused(verdict.reason === 'notOffered' ? 404 : 409, 'Not possible there')
  const end = minute + a.duration_minutes
  return Object.assign(a, {
    barber_id: target.barber_id,
    barber_name: found(data.barbers.find((b) => b.id === target.barber_id)).name,
    date: target.date,
    time: target.time,
    end_time: toTime(end),
    after_hours: end > (dayHours(target.date)?.close ?? 0),
    moved_at: new Date().toISOString(),
  })
}

function findCustomers({ data, query }: Call) {
  const plain = (text: string) =>
    text
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
  const q = plain(query.get('q') ?? '')
  const matches = data.appointments.filter(
    (a) => plain(a.customer_name).includes(q) || (/\d{3}/.test(q) && a.customer_phone?.includes(q)),
  )
  const byName = new Map(
    matches.map((a) => [
      a.customer_name,
      { name: a.customer_name, phone: a.customer_phone, email: a.customer_email, lang: 'ro' },
    ]),
  )
  return [...byName.values()].slice(0, 8)
}

// --- lists that are edited ----------------------------------------------------------

/** The items of the days, and of the one barber, that the address asks for. */
function selected<T extends { date: string; barber_id: string }>(list: T[], query: URLSearchParams): T[] {
  const barberId = query.get('barber_id')
  const from = query.get('from') ?? shopToday()
  const to = query.get('to') ?? '9999'
  return list.filter((item) => item.date >= from && item.date <= to && (!barberId || item.barber_id === barberId))
}

function remove<T extends { id: string; barber_id: string | null }>(call: Call, list: T[]): null {
  const item = found(list.find((entry) => entry.id === call.params[0]))
  mustManage(call, item.barber_id)
  list.splice(list.indexOf(item), 1)
  return null
}

function addTo<T extends { id: string }>(list: T[], item: T): T {
  if (list.some(({ id }) => id === item.id)) throw new Refused(409, 'Exists')
  list.push(item)
  return item
}

/** As the server stores them: phone numbers as +40…, addresses in lower case. */
function contactValue(kind: BlockedContact['kind'], value: string): string {
  if (kind === 'email') return value.trim().toLowerCase()
  const phone = value.replace(/[ \-.()]/g, '').replace(/^00/, '+')
  return /^07\d{8}$/.test(phone) ? `+40${phone.slice(1)}` : phone
}

function blockContact(call: Call): BlockedContact {
  admin(call)
  const body = call.body as BlockedContactCreate
  const value = contactValue(body.kind, body.value)
  if (call.data.blocked.some((b) => b.kind === body.kind && b.value === value)) throw new Refused(409, 'Already blocked')
  const entry = {
    id: newId(call.data),
    kind: body.kind,
    value,
    note: body.note || null,
    created_at: new Date().toISOString(),
    created_by: staff(call).username,
  }
  call.data.blocked.unshift(entry)
  return entry
}

/** The public form refuses blocked customers, as the server does. */
function notBlocked(call: Call): Call {
  const body = call.body as { customer_phone: string; customer_email: string }
  const phone = contactValue('phone', body.customer_phone)
  const email = contactValue('email', body.customer_email)
  if (call.data.blocked.some((b) => b.value === (b.kind === 'phone' ? phone : email))) {
    throw new Refused(403, 'Online booking is not available')
  }
  return call
}

function newRecord() {
  const stamp = new Date().toISOString()
  return { active: true, created_at: stamp, updated_at: stamp }
}

function setOffer(call: Call): Service {
  const [barber_id = '', service_id = ''] = call.params
  mustManage(call, barber_id)
  const service = found(call.data.services.find((s) => s.id === service_id))
  const { price = null, duration_minutes = null } = call.body as Partial<Offer>
  const offer: Offer = { barber_id, service_id, price, duration_minutes }
  withoutOffer(call)
  call.data.offers.push(offer)
  return toPublic(service, offer)
}

function withoutOffer(call: Call): null {
  const [barberId, serviceId] = call.params
  mustManage(call, barberId)
  call.data.offers = call.data.offers.filter((o) => o.barber_id !== barberId || o.service_id !== serviceId)
  return null
}

function updateRecord(call: Call) {
  admin(call)
  const { data, params } = call
  const list: (BarberAdmin | ServiceAdmin)[] = params[0] === 'barbers' ? data.barbers : data.services
  const item = found(list.find(({ id }) => id === params[1]))
  const changes = call.body as { active?: boolean }
  if (changes.active === false && item.id === staff(call).barber_id) throw new Refused(409, 'Not your own')
  return Object.assign(item, changes, { updated_at: new Date().toISOString() })
}

// --- the addresses ------------------------------------------------------------------

type Route = [request: `${string} ${string}`, respond: (call: Call) => unknown]

const ROUTES: Route[] = [
  [
    'GET /barbers',
    ({ data }) =>
      data.barbers
        .filter((b) => b.active)
        .sort(bySortOrder)
        .map(({ id, name, image_url }) => ({ id, name, image_url })),
  ],
  ['GET /services', ({ data }) => data.services.filter((s) => s.active).sort(bySortOrder).map((s) => toPublic(s))],
  ['GET /barbers/:id/services', ({ data, params }) => offeredBy(data, params[0] ?? '')],
  [
    'GET /barbers/:id/slots',
    ({ data, params: [barberId = ''], query }) => {
      const ids = query.getAll('service_id')
      const date = query.get('date') ?? ''
      return { date, duration_minutes: bundle(data, barberId, ids).duration, slots: slotsOf(data, barberId, ids, date) }
    },
  ],
  [
    'GET /barbers/:id/available-dates',
    ({ data, params: [barberId = ''], query }) => {
      const ids = query.getAll('service_id')
      const month = query.get('month') ?? ''
      const days = monthGrid(month).flat().filter((day) => day !== null)
      return { month, dates: days.filter((day) => slotsOf(data, barberId, ids, day).some((s) => s.available)) }
    },
  ],
  ['POST /appointments', (call) => confirmation(book(notBlocked(call), 'online'))],
  ['GET /reviews', () => ({ reviews: [] })],

  ['GET /auth/me', staff],
  ['POST /auth/logout', () => null],

  [
    'GET /staff/appointments',
    (call) => {
      staff(call)
      return selected(call.data.appointments, call.query)
        .sort(byStart)
        .map((a) => withStanding(call.data, a))
    },
  ],
  [
    'POST /staff/appointments',
    (call) => {
      mustManage(call, (call.body as StaffBookingRequest).barber_id)
      return withStanding(call.data, book(call, 'barber'))
    },
  ],
  ['PATCH /staff/appointments/:id', (call) => withStanding(call.data, updateAppointment(call))],
  ['POST /staff/appointments/:id/move', (call) => withStanding(call.data, moveAppointment(call))],
  ['GET /staff/customers', (call) => staff(call) && findCustomers(call)],

  ['GET /staff/breaks', (call) => staff(call) && selected(call.data.breaks, call.query)],
  [
    'POST /staff/breaks',
    (call) => {
      const body = call.body as Omit<Break, 'id'>
      mustManage(call, body.barber_id)
      return addTo(call.data.breaks, { ...body, id: newId(call.data) })
    },
  ],
  ['DELETE /staff/breaks/:id', (call) => remove(call, call.data.breaks)],
  ['GET /staff/blocks', (call) => staff(call) && call.data.blocks.filter((b) => b.end_date >= shopToday())],
  [
    'POST /staff/blocks',
    (call) => {
      const body = call.body as Partial<Block> & Pick<Block, 'start_date' | 'end_date'>
      mustManage(call, body.barber_id)
      const none = { barber_id: null, service_id: null, category: null, reason: null }
      return addTo(call.data.blocks, { ...none, ...body, id: newId(call.data) })
    },
  ],
  ['DELETE /staff/blocks/:id', (call) => remove(call, call.data.blocks)],

  ['GET /staff/barbers/:id/offers', (call) => staff(call) && offeredBy(call.data, call.params[0] ?? '')],
  ['PUT /staff/barbers/:id/offers/:service', setOffer],
  ['DELETE /staff/barbers/:id/offers/:service', withoutOffer],

  [
    'GET /staff/barbers',
    (call) => {
      admin(call)
      return [...call.data.barbers].sort(bySortOrder)
    },
  ],
  [
    'GET /staff/services',
    (call) => {
      admin(call)
      return [...call.data.services].sort(bySortOrder)
    },
  ],
  [
    'POST /staff/barbers',
    (call) => {
      admin(call)
      return addTo(call.data.barbers, { image_url: null, ...newRecord(), ...(call.body as BarberAdmin) })
    },
  ],
  [
    'POST /staff/services',
    (call) => {
      admin(call)
      return addTo(call.data.services, { ...newRecord(), ...(call.body as ServiceAdmin) })
    },
  ],
  [
    'GET /staff/blocked-contacts',
    (call) => {
      admin(call)
      return call.data.blocked
    },
  ],
  ['POST /staff/blocked-contacts', blockContact],
  [
    'DELETE /staff/blocked-contacts/:id',
    (call) => {
      admin(call)
      const list = call.data.blocked
      list.splice(list.indexOf(found(list.find((entry) => entry.id === call.params[0]))), 1)
      return null
    },
  ],
  ['PATCH /staff/:list/:id', updateRecord],
]

/** Only `:list` is a parameter that must be one of two words. */
const PATTERNS = ROUTES.map(([request, respond]) => {
  const source = request.replace(':list', '(barbers|services)').replace(/:\w+/g, '([^/]+)')
  return { pattern: new RegExp(`^${source}$`), respond }
})

/** Answers one request over `data`, changing it when the request does. */
export function answer(data: DemoData, account: Account | null, path: string, { method = 'GET', body }: ApiOptions) {
  const [pathname = '', search] = path.split('?')
  for (const { pattern, respond } of PATTERNS) {
    const match = pattern.exec(`${method} ${pathname}`)
    if (!match) continue
    const params = match.slice(1).map(decodeURIComponent)
    try {
      const result = respond({ data, params, query: new URLSearchParams(search), body, account })
      // A copy: the page must not hold on to the demo's own objects.
      return { status: 200, data: structuredClone(result) }
    } catch (error) {
      if (error instanceof Refused) return { status: error.status, data: { detail: error.message } }
      throw error
    }
  }
  return { status: 404, data: { detail: 'Not part of the demo' } }
}
