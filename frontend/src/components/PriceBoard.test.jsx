import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import i18n from '../i18n.js'
import { usePriceList } from '../lib/usePriceList.ts'
import PriceBoard from './PriceBoard.jsx'

const service = (id, price, minutes = 30) => ({
  id,
  name: { ro: id, hu: id, en: id },
  description: null,
  category: 'men',
  duration_minutes: minutes,
  price,
})

const RESPONSES = {
  '/api/barbers': [
    { id: 'oxy', name: 'Oxy' },
    { id: 'peter', name: 'Péter' },
  ],
  '/api/services': [service('cut', 55), service('brows', 25), service('nobody', 10)],
  '/api/barbers/oxy/services': [service('cut', 70), service('brows', 25)],
  '/api/barbers/peter/services': [service('cut', 55)],
}

function List() {
  const { data, error } = usePriceList()
  if (error) return <p>failed</p>
  return (
    data && (
      <MemoryRouter>
        <PriceBoard {...data} labelledBy="x" />
      </MemoryRouter>
    )
  )
}

function stubApi(responses) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      const body = responses[new URL(url).pathname]
      return new Response(JSON.stringify(body ?? {}), { status: body ? 200 : 500 })
    }),
  )
}

beforeEach(() => i18n.changeLanguage('en'))
afterEach(() => vi.unstubAllGlobals())

test('every barber has a column with their own price', async () => {
  stubApi(RESPONSES)
  render(<List />)

  const cut = within(await screen.findByRole('row', { name: /^cut/ })).getAllByRole('cell')
  expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Service', 'Oxy', 'Péter'])
  expect(cut[0]).toHaveTextContent('70')
  expect(cut[1]).toHaveTextContent('55')
  expect(within(cut[1]).getByRole('link', { name: /cut.*Péter/ })).toHaveAttribute(
    'href',
    '/booking?barber=peter&services=cut',
  )

  const brows = within(screen.getByRole('row', { name: /^brows/ })).getAllByRole('cell')
  expect(brows[1]).toHaveTextContent('does not do this')
  expect(screen.queryByRole('row', { name: /^nobody/ })).not.toBeInTheDocument()
})

test('no partial price list when one barber fails to load', async () => {
  stubApi({ ...RESPONSES, '/api/barbers/oxy/services': undefined })
  render(<List />)
  expect(await screen.findByText('failed')).toBeInTheDocument()
})
