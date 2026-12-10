import logo from '../assets/logo.svg'

/**
 * The company logo, painted in the current text colour through a mask, so the same file
 * works on dark and light. Size it with a height class, e.g. `h-10`. Pass `label={null}`
 * when the surrounding link already names it.
 */
export default function Logo({ className = '', label = 'Oxyss' }) {
  const mask = `url("${logo}") center / contain no-repeat`
  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : 'true'}
      className={`inline-block aspect-[758/326] bg-current ${className}`}
      style={{ mask, WebkitMask: mask }}
    />
  )
}
