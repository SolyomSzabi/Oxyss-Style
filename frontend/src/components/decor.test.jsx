import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import FramedPhoto from './FramedPhoto.jsx'
import LedBars from './LedBars.jsx'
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

  it('colours LED bars per bar and hides them', () => {
    const { container } = render(<LedBars bars={[{ left: '0', top: '0', length: '10px', color: 'pink' }, { left: '0', top: '0', length: '10px' }]} />)
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true')
    const bars = container.querySelectorAll('.led-bar')
    expect(bars[0]).toHaveClass('led-bar--pink')
    expect(bars[1]).not.toHaveClass('led-bar--pink')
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
