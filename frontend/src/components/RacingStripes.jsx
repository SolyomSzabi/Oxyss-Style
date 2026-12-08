// On paper: oxblood, mustard, green. On ink the dark oxblood and green would vanish, so
// the dark tone uses bone, mustard and oxblood.
const TONES = {
  light: ['bg-oxblood', 'bg-mustard', 'bg-racing-green'],
  dark: ['bg-bone', 'bg-mustard', 'bg-oxblood'],
}

/** Three thin racing stripes. Decorative. */
export default function RacingStripes({ tone = 'light', className = '' }) {
  return (
    <div aria-hidden="true" className={`flex w-44 flex-col gap-[5px] ${className}`}>
      {(TONES[tone] ?? TONES.light).map((colour) => (
        <i key={colour} className={`block h-1.5 ${colour}`} />
      ))}
    </div>
  )
}
