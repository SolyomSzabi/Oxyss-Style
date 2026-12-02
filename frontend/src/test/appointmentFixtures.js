/** A staff appointment as GET /api/staff/appointments returns it. */
export function appointment(overrides = {}) {
  return {
    id: 'a1',
    barber_id: 'demo-1',
    barber_name: 'Demo',
    service_id: 'cut',
    service_name: { ro: 'Tuns', hu: 'Hajvágás', en: 'Haircut' },
    date: '2026-12-02',
    time: '10:00',
    end_time: '10:30',
    duration_minutes: 30,
    price: 60,
    after_hours: false,
    status: 'confirmed',
    customer_name: 'Ana Test',
    customer_phone: '+40700000102',
    customer_email: 'ana@example.com',
    note: null,
    source: 'online',
    created_at: '2026-12-01T09:00:00Z',
    ...overrides,
  }
}

export const BARBERS = [
  { id: 'demo-1', name: 'Demo', image_url: null },
  { id: 'demo-2', name: 'Boss', image_url: null },
]

export const SERVICES = [
  {
    id: 'cut',
    name: { ro: 'Tuns', hu: 'Hajvágás', en: 'Haircut' },
    description: null,
    category: 'men',
    duration_minutes: 30,
    price: 60,
    after_hours_price: 120,
  },
  {
    id: 'color',
    name: { ro: 'Vopsit', hu: 'Festés', en: 'Colouring' },
    description: null,
    category: 'women',
    duration_minutes: 60,
    price: 90,
    after_hours_price: null,
  },
]
