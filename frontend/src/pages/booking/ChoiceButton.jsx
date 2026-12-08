/**
 * A large selectable option (stylist, service). The selected one turns ink with bone
 * text and a mustard offset shadow.
 */
export default function ChoiceButton({ selected, onClick, disabled = false, children, className = '' }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={`w-full border-2 p-4 text-left transition-colors md:p-5 ${
        selected
          ? 'border-ink bg-ink text-bone shadow-[4px_4px_0_var(--color-mustard)]'
          : 'border-ink/30 bg-bone hover:border-ink disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-ink/30'
      } ${className}`}
    >
      {children}
    </button>
  )
}
