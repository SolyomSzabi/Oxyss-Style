import { useEffect, useRef, useState } from 'react'

/**
 * Marks itself with data-in the first time it scrolls into view; `.cut-in` elements inside
 * are then uncovered (see index.css). Without IntersectionObserver everything just shows.
 */
export default function Reveal({ as: Tag = 'div', children, ...rest }) {
  const ref = useRef(null)
  const [seen, setSeen] = useState(() => typeof window !== 'undefined' && !('IntersectionObserver' in window))

  useEffect(() => {
    if (seen) return undefined
    const observer = new IntersectionObserver(
      (entries) => entries.some((entry) => entry.isIntersecting) && setSeen(true),
      { rootMargin: '0px 0px -10% 0px' },
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [seen])

  return (
    <Tag ref={ref} data-in={seen ? '' : undefined} {...rest}>
      {children}
    </Tag>
  )
}
