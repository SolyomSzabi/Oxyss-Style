import { useTranslation } from 'react-i18next'

const STYLES = {
  pending: 'border-muted text-muted',
  confirmed: 'border-ink bg-ink text-bone',
  completed: 'border-emerald-800 text-emerald-900',
  cancelled: 'border-ink/40 text-ink/60 line-through',
  no_show: 'border-oxblood text-oxblood',
}

/** The status as a word, never colour alone. */
export default function StatusBadge({ status, className = '' }) {
  const { t } = useTranslation('staff')
  return (
    <span
      className={`inline-block border px-2 py-0.5 text-xs font-semibold tracking-wide uppercase ${STYLES[status] ?? 'border-ink'} ${className}`}
    >
      {t(`status.${status}`, { defaultValue: status })}
    </span>
  )
}
