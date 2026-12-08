import { useOpenStatus } from '../lib/useOpenStatus.js'

/** "Open until 19:00" / "Closed, opens tomorrow at 9:00" with a light, refreshed every minute. */
export default function OpenStatus({ className = '' }) {
  const { open, text } = useOpenStatus()

  return (
    <p className={`flex items-center gap-2.5 ${className}`}>
      <span
        aria-hidden="true"
        className={`inline-block h-2.5 w-2.5 rounded-full ${
          open ? 'bg-racing-green shadow-[0_0_0_3px_rgb(46_91_69/0.25)]' : 'bg-muted'
        }`}
      />
      {text}
    </p>
  )
}
