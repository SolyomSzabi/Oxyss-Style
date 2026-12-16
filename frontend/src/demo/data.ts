import type { Appointment, BarberAdmin, Block, BlockedContact, Break, ServiceAdmin } from '../api/types.ts'
import { addDays, shopNowTime, shopToday } from '../lib/dates.ts'
import { dayHours, toTime } from '../lib/timeline.js'

/** A barber's own price and duration; null means the service's default. */
export interface Offer {
  barber_id: string
  service_id: string
  price: number | null
  duration_minutes: number | null
}

export interface DemoData {
  /** The day it was made for; an older one is made anew. */
  madeOn: string
  nextId: number
  barbers: BarberAdmin[]
  services: ServiceAdmin[]
  offers: Offer[]
  appointments: Appointment[]
  breaks: Break[]
  blocks: Block[]
  blocked: BlockedContact[]
}

const DAYS_BACK = 7
const DAYS_AHEAD = 14
const LUNCH = { start: 13 * 60, end: 13 * 60 + 45 }
const CREATED = '2026-01-05T08:00:00Z'

// Everyone here is made up; the phone numbers and addresses belong to nobody.
const CUSTOMERS = [
  'Bence Minta',
  'Ana Exemplu',
  'Dávid Próba',
  'Ioana Test',
  'Réka Minta',
  'Mihai Exemplu',
  'Zsófia Próba',
  'Vlad Test',
  'Eszter Minta',
  'Radu Exemplu',
  'Nóra Próba',
  'Elena Test',
].map((name, index) => ({
  name,
  phone: `+4070000${String(index + 1).padStart(4, '0')}`,
  email: `demo${index + 1}@example.com`,
}))

const BARBERS = [
  { id: 'alex', name: 'Alex', offers: ['men-cut', 'beard', 'kids-cut'] },
  { id: 'kata', name: 'Kata', offers: ['men-cut', 'women-cut', 'colour', 'styling', 'kids-cut'] },
  { id: 'dani', name: 'Dani', offers: ['men-cut', 'beard'] },
]

const SERVICES: Omit<ServiceAdmin, 'description' | 'sort_order' | 'active' | 'created_at' | 'updated_at'>[] = [
  {
    id: 'men-cut',
    name: { ro: 'Tuns bărbați', hu: 'Férfi hajvágás', en: "Men's haircut" },
    category: 'men',
    duration_minutes: 30,
    base_price: 60,
    after_hours_price: 90,
  },
  {
    id: 'beard',
    name: { ro: 'Aranjat barba', hu: 'Szakálligazítás', en: 'Beard trim' },
    category: 'men',
    duration_minutes: 15,
    base_price: 35,
    after_hours_price: 50,
  },
  {
    id: 'women-cut',
    name: { ro: 'Tuns femei', hu: 'Női hajvágás', en: "Women's haircut" },
    category: 'women',
    duration_minutes: 45,
    base_price: 90,
    after_hours_price: null,
  },
  {
    id: 'colour',
    name: { ro: 'Vopsit', hu: 'Hajfestés', en: 'Colouring' },
    category: 'women',
    duration_minutes: 90,
    base_price: 180,
    after_hours_price: null,
  },
  {
    id: 'styling',
    name: { ro: 'Coafat', hu: 'Hajformázás', en: 'Styling' },
    category: 'women',
    duration_minutes: 30,
    base_price: 70,
    after_hours_price: null,
  },
  {
    id: 'kids-cut',
    name: { ro: 'Tuns copii', hu: 'Gyerek hajvágás', en: "Children's haircut" },
    category: 'children',
    duration_minutes: 20,
    base_price: 40,
    after_hours_price: null,
  },
]

/** Picks from lists, always in the same "random" order, so the demo looks alike for everybody. */
function picker(seed: number) {
  let state = seed
  const below = (limit: number) => {
    state = (state * 48271) % 2147483647
    return state % limit
  }
  return { below, from: <T>(list: T[]) => list[below(list.length)] as T }
}

// Only these two ever miss an appointment, or nearly everybody would seem unreliable.
const UNRELIABLE = ['Vlad Test', 'Réka Minta']

function statusOf(past: boolean, roll: number, customer: string): Appointment['status'] {
  if (roll === 0) return 'cancelled'
  if (past) return roll < 5 && UNRELIABLE.includes(customer) ? 'no_show' : 'completed'
  return roll === 2 ? 'pending' : 'confirmed'
}

export function makeDemoData(now = new Date()): DemoData {
  const today = shopToday(now)
  const time = shopNowTime(now)
  const pick = picker(20261210)
  const record = (index: number) => ({ sort_order: index + 1, active: true, created_at: CREATED, updated_at: CREATED })

  const services = SERVICES.map((service, index) => ({ ...service, description: null, ...record(index) }))
  const data: DemoData = {
    madeOn: today,
    nextId: 1,
    barbers: BARBERS.map(({ id, name }, index) => ({ id, name, image_url: null, ...record(index) })),
    services,
    offers: BARBERS.flatMap(({ id, offers }) =>
      offers.map((service_id) => ({ barber_id: id, service_id, price: null, duration_minutes: null })),
    ),
    appointments: [],
    breaks: [],
    blocks: [],
    blocked: [],
  }
  const newId = () => `demo-${data.nextId++}`

  for (let offset = -DAYS_BACK; offset <= DAYS_AHEAD; offset++) {
    const date = addDays(today, offset)
    const hours = dayHours(date)
    if (!hours) continue
    const fullDay = hours.close > LUNCH.end

    for (const barber of BARBERS) {
      if (fullDay) {
        const [start_time, end_time] = [toTime(LUNCH.start), toTime(LUNCH.end)]
        data.breaks.push({ id: newId(), barber_id: barber.id, date, start_time, end_time, title: 'Pauză' })
      }
      const offered = services.filter((service) => barber.offers.includes(service.id))
      let start = hours.open + 15 * pick.below(4)
      for (;;) {
        const service = pick.from(offered)
        const customer = pick.from(CUSTOMERS)
        const meetsLunch = fullDay && start < LUNCH.end && start + service.duration_minutes > LUNCH.start
        if (meetsLunch) start = LUNCH.end
        const end = start + service.duration_minutes
        if (end > hours.close) break
        data.appointments.push({
          id: newId(),
          barber_id: barber.id,
          barber_name: barber.name,
          service_id: service.id,
          service_ids: [service.id],
          service_name: service.name,
          date,
          time: toTime(start),
          end_time: toTime(end),
          duration_minutes: service.duration_minutes,
          price: service.base_price,
          after_hours: false,
          status: statusOf(`${date} ${toTime(end)}` <= `${today} ${time}`, pick.below(14), customer.name),
          customer_name: customer.name,
          customer_phone: customer.phone,
          customer_email: customer.email,
          note: null,
          source: pick.below(3) === 0 ? 'barber' : 'online',
          created_at: CREATED,
          no_shows: 0, // both are worked out when asked for
          blocked: false,
        })
        // The days after the next few fill up more slowly, as in life.
        start = end + 15 * pick.below(offset < 4 ? 5 : 12)
      }
    }
  }
  return data
}
