/**
 * An oval race-number plate, like the "71" on the café racer. Purely decorative
 * (aria-hidden). Place it absolutely inside a `relative` parent and position it with
 * `className`.
 */
export default function RacePlate({ number = '71', caption = 'Oxyss', className = '' }) {
  return (
    <div
      aria-hidden="true"
      className={`grid h-[6.2rem] w-[8.5rem] -rotate-[8deg] place-items-center rounded-[50%] border-4 border-ink bg-bone text-center text-ink ${className}`}
    >
      <span>
        <b className="block font-display text-[2.6rem] leading-none font-normal">{number}</b>
        <small className="label text-[0.7rem] tracking-[0.14em]">{caption}</small>
      </span>
    </div>
  )
}
