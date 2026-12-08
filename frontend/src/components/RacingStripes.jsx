/** Three thin racing stripes (oxblood, mustard, green). Decorative. */
export default function RacingStripes({ className = '' }) {
  return (
    <div aria-hidden="true" className={`flex w-44 flex-col gap-[5px] ${className}`}>
      <i className="block h-1.5 bg-oxblood" />
      <i className="block h-1.5 bg-mustard" />
      <i className="block h-1.5 bg-racing-green" />
    </div>
  )
}
