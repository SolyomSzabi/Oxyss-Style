const TONES = {
  info: 'border-ink bg-paper-2 text-ink',
  success: 'border-leaf bg-leaf/10 text-ink',
  error: 'border-alert bg-alert/10 text-ink',
}

/** A short message. Errors use role="alert" so screen readers announce them at once. */
export default function Notice({ tone = 'info', children, className = '' }) {
  if (!children) return null
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
      className={`border-l-4 px-4 py-3 text-[0.95rem] ${TONES[tone]} ${className}`}
    >
      {children}
    </div>
  )
}
