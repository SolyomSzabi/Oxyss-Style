import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import '../test/staffI18n.js'
import SiteHeader from './SiteHeader.jsx'

function mount(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <SiteHeader />
    </MemoryRouter>,
  )
}

afterEach(() => vi.restoreAllMocks())

describe('SiteHeader', () => {
  it('scrolls back to the top when the logo is clicked on the home page', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    mount('/')
    await userEvent.click(screen.getByRole('link', { name: 'Oxyss, home page' }))
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }))
  })

  it('leaves scrolling to the page change when the logo leads elsewhere', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    mount('/gallery')
    await userEvent.click(screen.getByRole('link', { name: 'Oxyss, home page' }))
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('has the staff login in the phone menu', async () => {
    mount('/')
    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }))
    expect(screen.getByRole('link', { name: 'Staff Login' })).toHaveAttribute('href', '/staff')
  })
})
