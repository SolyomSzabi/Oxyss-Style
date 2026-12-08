import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BARBERS } from '../../../test/appointmentFixtures.js'
import { adminAccount, barberAccount, jsonResponse, renderStaff, signedIn, stubFetch } from '../../../test/staffTestUtils.jsx'
import Offers from './Offers.jsx'
import { parseDuration, parsePrice } from '../../../lib/offerInput.js'

const SERVICES = [
  { id: 'cut', name: { ro: 'Tuns', hu: 'Hajvágás', en: 'Haircut' }, category: 'men', price: 60, duration_minutes: 30 },
  { id: 'beard', name: { ro: 'Barbă', hu: 'Szakáll', en: 'Beard' }, category: 'men', price: 40, duration_minutes: 20 },
]
// The barber offers the haircut at 70 RON (default 60) and the beard at the default price.
const OFFERS = [
  { id: 'cut', price: 70, duration_minutes: 30 },
  { id: 'beard', price: 40, duration_minutes: 20 },
]

function mount(account = barberAccount, path = '/staff/offers') {
  signedIn(account)
  const fetchMock = stubFetch({
    'GET /auth/me': [200, account],
    'GET /barbers': [200, BARBERS],
    'GET /services': [200, SERVICES],
    'GET /staff/barbers/': [200, OFFERS.slice(0, 2)],
    'PUT /staff/barbers/': () => jsonResponse(200, {}),
    'DELETE /staff/barbers/': () => jsonResponse(204),
  })
  renderStaff(<Offers />, { path })
  return fetchMock
}
const calls = (m, method) => m.mock.calls.filter((c) => c[1]?.method === method)

beforeEach(() => sessionStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('parsing', () => {
  it('accepts empty as default and rejects bad numbers', () => {
    expect(parsePrice('')).toBeNull()
    expect(parsePrice('65,5')).toBe(65.5)
    expect(parsePrice('1.234')).toBeUndefined()
    expect(parsePrice('-3')).toBeUndefined()
    expect(parseDuration('')).toBeNull()
    expect(parseDuration('45')).toBe(45)
    expect(parseDuration('47')).toBeUndefined()
    expect(parseDuration('500')).toBeUndefined()
  })
})

describe('Offers', () => {
  it('shows the own value, and a value equal to the default as empty', async () => {
    mount()
    const prices = await screen.findAllByLabelText('Price (RON)')
    expect(prices[0]).toHaveValue('70')
    expect(prices[1]).toHaveValue('')
    expect(prices[1]).toHaveAttribute('placeholder', expect.stringContaining('40'))
  })

  it('saves a price with PUT, sending null for the unchanged duration', async () => {
    const user = userEvent.setup()
    const fetchMock = mount()
    const prices = await screen.findAllByLabelText('Price (RON)')
    await user.clear(prices[0])
    await user.type(prices[0], '75')
    await user.click(screen.getAllByRole('button', { name: 'Save' })[0])
    await waitFor(() => expect(calls(fetchMock, 'PUT')).toHaveLength(1))
    expect(String(calls(fetchMock, 'PUT')[0][0])).toContain('/staff/barbers/demo-1/offers/cut')
    expect(JSON.parse(calls(fetchMock, 'PUT')[0][1].body)).toEqual({ price: 75, duration_minutes: null })
  })

  it('sends null when the price is set back to the default', async () => {
    const user = userEvent.setup()
    const fetchMock = mount()
    const prices = await screen.findAllByLabelText('Price (RON)')
    await user.clear(prices[0])
    await user.click(screen.getAllByRole('button', { name: 'Save' })[0])
    await waitFor(() => expect(calls(fetchMock, 'PUT')).toHaveLength(1))
    expect(JSON.parse(calls(fetchMock, 'PUT')[0][1].body).price).toBeNull()
  })

  it('removes the offer with DELETE when "offered" is switched off', async () => {
    const user = userEvent.setup()
    const fetchMock = mount()
    await user.click(await screen.findByLabelText('I offer this service: Beard'))
    await user.click(screen.getAllByRole('button', { name: 'Save' })[1])
    await waitFor(() => expect(calls(fetchMock, 'DELETE')).toHaveLength(1))
    expect(String(calls(fetchMock, 'DELETE')[0][0])).toContain('/offers/beard')
  })

  it('refuses an invalid duration without calling the API', async () => {
    const user = userEvent.setup()
    const fetchMock = mount()
    const durations = await screen.findAllByLabelText('Duration (minutes)')
    await user.type(durations[0], '7')
    await user.click(screen.getAllByRole('button', { name: 'Save' })[0])
    expect(await screen.findByText(/Duration: 5 to 480/)).toBeInTheDocument()
    expect(calls(fetchMock, 'PUT')).toHaveLength(0)
  })

  it('only admins get a barber picker, and it loads that barber', async () => {
    mount(barberAccount, '/staff/offers?barber=demo-2')
    await screen.findAllByLabelText('Price (RON)')
    expect(screen.queryByLabelText('Stylist')).toBeNull()
  })

  it('an admin can open another barber', async () => {
    const fetchMock = mount(adminAccount, '/staff/offers?barber=demo-1')
    await screen.findAllByLabelText('Price (RON)')
    expect(screen.getByLabelText('Stylist')).toHaveValue('demo-1')
    expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('/staff/barbers/demo-1/offers'))).toBe(true)
  })
})
