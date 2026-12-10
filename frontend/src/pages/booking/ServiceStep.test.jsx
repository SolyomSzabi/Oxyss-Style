import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import '../../test/staffI18n.js'
import { MAX_SERVICES } from '../../lib/bundle.ts'
import ServiceStep from './ServiceStep.tsx'

const service = (id, name, category, price, minutes) => ({
  id,
  name: { ro: name, hu: name, en: name },
  description: null,
  category,
  price,
  duration_minutes: minutes,
})
const LIST = [
  service('cut', 'Haircut', 'men', 60, 30),
  service('beard', 'Beard trim', 'men', 30, 15),
  service('color', 'Colouring', 'women', 100, 60),
  service('blow', 'Blow-dry', 'women', 50, 30),
  service('kids', 'Kids haircut', 'children', 40, 20),
]
const query = { data: LIST, loading: false, error: null }

describe('ServiceStep', () => {
  it('ticks several services, shows the total and confirms them in list order', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    render(<ServiceStep services={query} selectedIds={[]} onConfirm={onConfirm} />)

    const next = screen.getByRole('button', { name: 'Continue' })
    expect(next).toBeDisabled()
    await user.click(screen.getByRole('button', { name: /Colouring/ }))
    await user.click(screen.getByRole('button', { name: /^Haircut/ }))

    expect(screen.getByRole('button', { name: /Colouring/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('2 services selected')).toBeInTheDocument()
    expect(screen.getByText(/90 minutes/)).toBeInTheDocument()
    await user.click(next)
    expect(onConfirm).toHaveBeenCalledWith(['cut', 'color'])
  })

  it('untoggles and stops at the maximum', async () => {
    const user = userEvent.setup()
    render(<ServiceStep services={query} selectedIds={['cut']} onConfirm={() => {}} />)

    await user.click(screen.getByRole('button', { name: /^Haircut/ }))
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled()

    for (const name of [/^Haircut/, /Beard/, /Colouring/, /Blow/].slice(0, MAX_SERVICES)) {
      await user.click(screen.getByRole('button', { name }))
    }
    expect(screen.getByRole('button', { name: /Kids/ })).toBeDisabled()
  })
})
