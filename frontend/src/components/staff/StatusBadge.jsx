import { useTranslation } from 'react-i18next'

const STYLES = {
  pending: 'border-vein text-vein',
  confirmed: 'border-wall bg-wall text-bone',
  completed: 'border-emerald-800 text-emerald-900',
  cancelled: 'border-wall/40 text-wall/60 line-through',
  no_show: 'border-neon text-neon-hover',
}

/** The status as a word, never colour alone. */
export default function StatusBadge({ status, className = '' }) {
  const { t } = useTranslation('staff')
  return (
    <span
      className={`inline-block border px-2 py-0.5 text-xs font-semibold tracking-wide uppercase ${STYLES[status] ?? 'border-wall'} ${className}`}
    >
      {t(`status.${status}`, { defaultValue: status })}
    </span>
  )
}
