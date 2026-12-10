import { useHydrated } from '../lib/useHydrated.js'
import { useOpenStatus } from '../lib/useOpenStatus.js'

/** "Open until 19:00" / "Closed, opens tomorrow at 9:00" with a light, refreshed every minute. */
export default function OpenStatus({ className = '' }) {
  const { open, text } = useOpenStatus()
  // Prerendered pages hold the place: what is true at build time is not true for the visitor.
  const known = useHydrated()

  return (
    <p className={`flex items-center gap-2.5 ${className}`}>
      <span
        aria-hidden="true"
        className={`inline-block h-2.5 w-2.5 rounded-full ${
          known && open ? 'bg-leaf' : 'bg-muted'
        }`}
      />
      {known ? text : '\u00a0'}
    </p>
  )
}
