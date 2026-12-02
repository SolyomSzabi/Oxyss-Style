/**
 * A large selectable option (barber, service). Selected options light up: slate with
 * bone text, like the dark walls of the shop.
 */
export default function ChoiceButton({ selected, onClick, children, className = '' }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`w-full border-2 p-4 text-left transition-colors md:p-5 ${
        selected ? 'border-wall bg-wall text-bone' : 'border-marble-shade bg-white/60 hover:border-vein/60'
      } ${className}`}
    >
      {children}
    </button>
  )
}
