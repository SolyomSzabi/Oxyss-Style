import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import FramedPhoto from './FramedPhoto.jsx'
import Patch from './Patch.jsx'
import RacePlate from './RacePlate.jsx'
import RacingStripes from './RacingStripes.jsx'

describe('Patch', () => {
  it('shows its content and can be a link', () => {
    render(
      <Patch as="a" href="tel:+40000" variant="mustard">
        <Patch.Big>Call</Patch.Big>
        now
      </Patch>,
    )
    const link = screen.getByRole('link', { name: /Call/ })
    expect(link).toHaveAttribute('href', 'tel:+40000')
    expect(link).toHaveClass('bg-mustard')
  })

  it('falls back to green for an unknown variant', () => {
    render(<Patch variant="nope">x</Patch>)
    expect(screen.getByText('x').parentElement).toHaveClass('bg-racing-green')
  })
})

describe('decorations', () => {
  it('hides the race plate and the stripes from assistive technology', () => {
    const { container } = render(
      <>
        <RacePlate />
        <RacingStripes />
      </>,
    )
    expect(screen.queryByText('71')).toBeInTheDocument()
    for (const el of container.children) expect(el).toHaveAttribute('aria-hidden', 'true')
  })

  it('switches the racing stripes to colours that show on ink', () => {
    const { container } = render(<RacingStripes tone="dark" />)
    expect(container.querySelector('.bg-bone')).toBeInTheDocument()
    expect(container.querySelector('.bg-racing-green')).toBeNull()
  })
})

describe('FramedPhoto', () => {
  it('renders the photo with its caption', () => {
    render(<FramedPhoto src="/x.jpg" alt="" caption="The desk" />)
    expect(screen.getByText('The desk').tagName).toBe('FIGCAPTION')
  })

  it('has no caption element without a caption', () => {
    const { container } = render(<FramedPhoto src="/x.jpg" alt="Shop" />)
    expect(container.querySelector('figcaption')).toBeNull()
    expect(screen.getByRole('img', { name: 'Shop' })).toBeInTheDocument()
  })
})
