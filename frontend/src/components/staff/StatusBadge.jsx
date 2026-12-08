import { useTranslation } from 'react-i18next'

const STYLES = {
  pending: 'border-muted text-muted',
  confirmed: 'border-ink bg-ink text-bone',
  completed: 'border-racing-green text-racing-green',
  cancelled: 'border-ink/40 text-muted line-through',
  no_show: 'border-oxblood text-oxblood',
}

/** The status as a word, never colour alone. */
export default function StatusBadge({ status, className = '' }) {
  const { t } = useTranslation('staff')
  return (
    <span
      className={`inline-block border px-2 py-0.5 label text-xs tracking-wide ${STYLES[status] ?? 'border-ink'} ${className}`}
    >
      {t(`status.${status}`, { defaultValue: status })}
    </span>
  )
}
