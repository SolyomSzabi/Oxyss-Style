import logoMask from '../assets/logo-mask.png'

// Width / height of logo-mask.png (the company logo, cropped to the mark).
const RATIO = 758 / 326

/**
 * The company logo, painted in the current text colour through a mask, so the same
 * file works on the dark walls (LED white) and on marble (slate).
 * Size it with a height class, e.g. `h-10`. Pass `label={null}` when the surrounding
 * link already names it.
 */
export default function Logo({ className = '', label = 'Oxyss' }) {
  const mask = `url(${logoMask})`
  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : 'true'}
      className={`inline-block bg-current ${className}`}
      style={{
        aspectRatio: RATIO,
        maskImage: mask,
        WebkitMaskImage: mask,
        maskSize: 'contain',
        WebkitMaskSize: 'contain',
        maskRepeat: 'no-repeat',
        WebkitMaskRepeat: 'no-repeat',
        maskPosition: 'center',
        WebkitMaskPosition: 'center',
      }}
    />
  )
}
