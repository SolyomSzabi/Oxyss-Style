import { useTranslation } from 'react-i18next'

import { SHOP } from '../../lib/shop.js'

/** Loading / error / empty handling around a useApi() result; renders children(data) otherwise. */
export default function StepStatus({ query, emptyText, children }) {
  const { t } = useTranslation()

  if (query.loading) return <p className="text-muted" aria-live="polite">{t('common.loading')}</p>
  if (query.error) {
    return (
      <p role="alert">
        {t('booking.loadError')}{' '}
        <a href={SHOP.phoneHref} className="font-semibold underline underline-offset-2">
          {SHOP.phoneDisplay}
        </a>
      </p>
    )
  }
  if (!query.data?.length) return <p>{emptyText}</p>
  return children(query.data)
}
