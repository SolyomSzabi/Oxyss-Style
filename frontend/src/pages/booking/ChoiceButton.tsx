import type { ReactNode } from 'react'

interface ChoiceButtonProps {
  selected: boolean
  onClick: () => void
  disabled?: boolean
  children: ReactNode
  className?: string
}

/**
 * A large selectable option (stylist, service). The selected one turns ink with
 * white text.
 */
export default function ChoiceButton({ selected, onClick, disabled = false, children, className = '' }: ChoiceButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={`w-full rounded-lg border p-4 text-left transition-colors md:p-5 ${
        selected
          ? 'border-ink bg-ink text-bone'
          : 'border-ink/25 bg-bone hover:border-ink disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-ink/25'
      } ${className}`}
    >
      {children}
    </button>
  )
}
