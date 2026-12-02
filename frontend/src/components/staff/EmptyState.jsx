export default function EmptyState({ children, className = '' }) {
  return <p className={`border border-dashed border-greige px-4 py-8 text-center text-wall/70 ${className}`}>{children}</p>
}
