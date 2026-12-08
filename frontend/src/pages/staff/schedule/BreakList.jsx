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

/** Upcoming breaks. Delete is shown for admins and for the break's own barber. */
export default function BreakList({ query, barberName, onChanged }) {
  const { t, i18n } = useTranslation('staff')
  const { account, isAdmin, request } = useAuth()
  const locale = localeFor(i18n.resolvedLanguage)
  const [busyId, setBusyId] = useState(null)
  const [failure, setFailure] = useState(null)

  async function remove(item) {
    setBusyId(item.id)
    setFailure(null)
    try {
      await request(`/staff/breaks/${encodeURIComponent(item.id)}`, { method: 'DELETE' })
    } catch (error) {
      setFailure(errorKey(error))
    } finally {
      setBusyId(null)
      onChanged() // delete and a vanished item both end in a fresh list
    }
  }

  if (query.loading) return <p role="status">{t('common.loading')}</p>
  if (query.error && !query.data) return <ErrorState error={query.error} onRetry={query.reload} />
  const items = [...(query.data ?? [])].sort((a, b) => `${a.date} ${a.start_time}`.localeCompare(`${b.date} ${b.start_time}`))
  if (items.length === 0) return <EmptyState>{t('schedule.breaks.empty')}</EmptyState>

  return (
    <div className="space-y-3">
      <Notice tone="error">{failure && t(failure)}</Notice>
      <ul className="divide-y divide-paper-line border border-paper-line bg-white">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
            <div className="min-w-0">
              <p className="font-semibold">
                {formatDay(item.date, locale, { weekday: 'short', day: 'numeric', month: 'long' })}, {item.start_time}–{item.end_time}
              </p>
              <p className="break-words text-ink/80">
                {item.title}
                {item.barber_id !== account.barber_id && <span className="text-ink/60"> · {barberName(item.barber_id)}</span>}
              </p>
            </div>
            {(isAdmin || item.barber_id === account.barber_id) && (
              <ConfirmButton disabled={busyId === item.id} className={secondaryButton} onConfirm={() => remove(item)}>
                {t('common.delete')}{' '}
                <span className="sr-only">{item.title}</span>
              </ConfirmButton>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
