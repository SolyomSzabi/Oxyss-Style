/**
 * The dark "price sign" frame: rounded corners, a double bone border with an outline
 * offset from it. Put a PriceBoard with `variant="sign"` inside. Lives on an ink band.
 */
export default function PriceSign({ className = '', children }) {
  return (
    <div
      className={`rounded-[14px] border-[3px] border-double border-bone bg-ink px-4 py-6 text-bone outline outline-1 outline-offset-[6px] outline-bone sm:px-8 sm:py-8 ${className}`}
    >
      {children}
    </div>
  )
}
