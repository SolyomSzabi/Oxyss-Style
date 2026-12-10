import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { SHOP } from '../../lib/shop.ts'
import type { Query } from '../../lib/useApi.ts'

interface StepStatusProps<T> {
  query: Pick<Query<T[]>, 'data' | 'error' | 'loading'>
  emptyText: string
  children: (data: T[]) => ReactNode
}

/** Loading / error / empty handling around a useApi() result; renders children(data) otherwise. */
export default function StepStatus<T>({ query, emptyText, children }: StepStatusProps<T>) {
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
