import { useEffect, useState } from 'react'

import Notice from './Notice.jsx'

/**
 * A short message that floats over the page (so it never pushes the content down) and hides
 * itself after a few seconds. It is still announced to screen readers (Notice has the live
 * region). Give it a new `key` to show it again.
 */
export default function Toast({ tone = 'info', children, duration = 4000 }) {
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), duration)
    return () => clearTimeout(timer)
  }, [duration])

  if (!visible || !children) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-50 flex justify-center px-3">
      {/* The tones are see-through; without a solid ground the menu shows through the text. */}
      <div className="pointer-events-auto w-full max-w-md bg-paper-2 shadow-lg">
        <Notice tone={tone}>
          {children}
        </Notice>
      </div>
    </div>
  )
}
