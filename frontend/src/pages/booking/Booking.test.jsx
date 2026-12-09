import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { LocationProbe, stubFetch } from '../../test/staffTestUtils.jsx'
import Booking from './Booking.jsx'

const name = (en) => ({ ro: en, hu: en, en })
const SERVICES = [
  { id: 'cut', name: name('Haircut'), description: null, category: 'men', price: 60, duration_minutes: 30 },
  { id: 'color', name: name('Colouring'), description: null, category: 'women', price: 100, duration_minutes: 60 },
]

function BrowserBack() {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => navigate(-1)}>
      browser back
    </button>
  )
}

function mount(path) {
  stubFetch({
    'GET /barbers/amy/services': [200, SERVICES],
    'GET /barbers/amy/available-dates': [200, { dates: [] }],
    'GET /barbers': [200, [{ id: 'amy', name: 'Amy', image_url: null }]],
  })
  render(
    <MemoryRouter initialEntries={[path]}>
      <LocationProbe />
      <BrowserBack />
      <Booking />
    </MemoryRouter>,
  )
}

beforeAll(() => {
  Element.prototype.scrollIntoView ??= () => {} // not in jsdom; the page scrolls to each step
})
afterEach(() => vi.unstubAllGlobals())

describe('Booking', () => {
  it('keeps the ticked services when they are changed from the summary', async () => {
    const user = userEvent.setup()
    mount('/booking?barber=amy&services=cut,color')

    expect(await screen.findByRole('heading', { name: 'Choose a day and time' })).toBeInTheDocument()
    expect(screen.getByText('Haircut + Colouring')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Change' })[1])

    expect(await screen.findByRole('button', { name: /Colouring/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /Haircut/ })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: /Haircut/ }))
    await user.click(screen.getByRole('button', { name: 'Continue' }))

    expect(screen.getByTestId('location')).toHaveTextContent('/booking?barber=amy&services=color')
  })

  it('comes back to the ticked services with the browser back button', async () => {
    const user = userEvent.setup()
    mount('/booking?barber=amy')
    await user.click(await screen.findByRole('button', { name: /Haircut/ }))
    await user.click(screen.getByRole('button', { name: /Colouring/ }))
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByRole('heading', { name: 'Choose a day and time' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'browser back' }))

    expect(await screen.findByRole('button', { name: /Haircut/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /Colouring/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('still understands old single-service links', async () => {
    mount('/booking?barber=amy&service=cut')
    expect(await screen.findByRole('heading', { name: 'Choose a day and time' })).toBeInTheDocument()
  })
})
