import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import ConfirmButton from '../../../components/staff/ConfirmButton.jsx'
import EmptyState from '../../../components/staff/EmptyState.jsx'
import ErrorState from '../../../components/staff/ErrorState.jsx'
import Notice from '../../../components/staff/Notice.jsx'
import { secondaryButton } from '../../../components/staff/styles.js'
import { formatDay } from '../../../lib/dates.js'
import { localeFor } from '../../../lib/format.js'
import { useAuth } from '../../../lib/staffAuth.jsx'
import { errorKey } from '../../../lib/staffErrors.js'

/**
 * Current and future blocks. Delete is shown for admins and for blocks of the own
 * barber; shop-wide ones can only be removed by an admin.
 */
export default function BlockList({ query, barberName, serviceName, onChanged }) {
  const { t, i18n } = useTranslation('staff')
  const { account, isAdmin, request } = useAuth()
  const locale = localeFor(i18n.resolvedLanguage)
  const [busyId, setBusyId] = useState(null)
  const [failure, setFailure] = useState(null)

  async function remove(item) {
    setBusyId(item.id)
    setFailure(null)
    try {
      await request(`/staff/blocks/${encodeURIComponent(item.id)}`, { method: 'DELETE' })
    } catch (error) {
      setFailure(errorKey(error))
    } finally {
      setBusyId(null)
      onChanged()
    }
  }

  function who(item) {
    if (item.barber_id) return barberName(item.barber_id)
    return item.service_id || item.category ? t('schedule.blocks.whoEveryone') : t('schedule.blocks.whoShop')
  }

  function what(item) {
    if (item.service_id) return serviceName(item.service_id)
    if (item.category) return t(`categories.${item.category}`, { defaultValue: item.category })
    return null
  }

  if (query.loading) return <p role="status">{t('common.loading')}</p>
  if (query.error && !query.data) return <ErrorState error={query.error} onRetry={query.reload} />
  const items = [...(query.data ?? [])].sort((a, b) => a.start_date.localeCompare(b.start_date))
  if (items.length === 0) return <EmptyState>{t('schedule.blocks.empty')}</EmptyState>

  const day = (value) => formatDay(value, locale, { day: 'numeric', month: 'short', year: 'numeric' })

  return (
    <div className="space-y-3">
      <Notice tone="error">{failure && t(failure)}</Notice>
      <ul className="divide-y divide-paper-line border border-paper-line bg-white">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
            <div className="min-w-0">
              <p className="font-semibold">
                {item.start_date === item.end_date
                  ? day(item.start_date)
                  : t('schedule.blocks.range', { from: day(item.start_date), to: day(item.end_date) })}
              </p>
              <p className="break-words text-ink/80">
                {who(item)}
                {what(item) && ` · ${what(item)}`}
              </p>
              {item.reason && <p className="break-words text-sm whitespace-pre-line text-ink/70">{item.reason}</p>}
            </div>
            {(isAdmin || item.barber_id === account.barber_id) && (
              <ConfirmButton disabled={busyId === item.id} className={secondaryButton} onConfirm={() => remove(item)}>
                {t('common.delete')}{' '}
                <span className="sr-only">{who(item)}</span>
              </ConfirmButton>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
