import { useTranslation } from 'react-i18next'

import { CATEGORY_ORDER } from '../../lib/categories.ts'

/** What the colours of the bookings mean. */
export default function CategoryLegend({ className = '' }: { className?: string }) {
  const { t } = useTranslation('staff')
  const swatch = 'h-3 w-3 rounded-sm'
  return (
    <ul aria-label={t('appointments.legend.label')} className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-xs ${className}`}>
      {CATEGORY_ORDER.map((category) => (
        <li key={category} className="flex items-center gap-1.5">
          <span aria-hidden="true" className={swatch} style={{ background: `var(--color-cat-${category})` }} />
          {t(`categories.${category}`)}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className={`${swatch} bg-bone-dim`} />
        {t('appointments.legend.past')}
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className={`${swatch} ring-2 ring-oak`} />
        {t('appointments.legend.now')}
      </li>
    </ul>
  )
}
