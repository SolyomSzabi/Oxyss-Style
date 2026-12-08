export default function EmptyState({ children, className = '' }) {
  return <p className={`border border-dashed border-paper-line px-4 py-8 text-center text-ink/70 ${className}`}>{children}</p>
}
