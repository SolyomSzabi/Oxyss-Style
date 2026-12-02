const TONES = {
  info: 'border-wall-line bg-marble-shade text-wall',
  success: 'border-emerald-700 bg-emerald-50 text-emerald-900',
  error: 'border-neon bg-rose-50 text-rose-950',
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
