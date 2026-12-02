import { useTranslation } from 'react-i18next'

import { useAuth } from '../../../lib/staffAuth.jsx'

const STATUSES = ['pending', 'confirmed', 'completed', 'no_show', 'cancelled']

function chip(active) {
  return `inline-flex min-h-11 shrink-0 items-center border px-4 font-medium whitespace-nowrap transition-colors ${
    active ? 'border-wall bg-wall text-bone' : 'border-wall/40 bg-white hover:border-wall'
  }`
}

/**
 * All / Mine / one chip per barber, a status select and the "show cancelled" toggle.
 * `barber` is '' for everyone, otherwise a barber id. `onChange` gets the changed part.
 * The day view has no status filter (`showStatus` false): it shows the day as it is.
 * `compact` puts everything, "show cancelled" as a chip, in one row that scrolls sideways
 * without a visible scrollbar (phones).
 */
export default function AppointmentFilters({
  barbers,
  barber,
  status = '',
  showCancelled,
  showStatus = true,
  compact = false,
  onChange,
}) {
  const { t } = useTranslation('staff')
  const { account } = useAuth()
  const own = account?.barber_id
  const others = (barbers ?? []).filter((b) => b.id !== own)

  if (compact) {
    return (
      <div role="group" aria-label={t('appointments.filters.barber')} className="no-scrollbar flex min-w-0 flex-1 items-center gap-2 overflow-x-auto">
        <button type="button" aria-pressed={barber === ''} className={chip(barber === '')} onClick={() => onChange({ barber: '' })}>
          {t('appointments.filters.all')}
        </button>
        {own && (
          <button type="button" aria-pressed={barber === own} className={chip(barber === own)} onClick={() => onChange({ barber: own })}>
            {t('appointments.filters.mine')}
          </button>
        )}
        {others.map((b) => (
          <button key={b.id} type="button" aria-pressed={barber === b.id} className={chip(barber === b.id)} onClick={() => onChange({ barber: b.id })}>
            {b.name}
          </button>
        ))}
        <label className={`${chip(showCancelled)} relative cursor-pointer gap-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-neon`}>
          <input
            type="checkbox"
            checked={showCancelled}
            onChange={(event) => onChange({ showCancelled: event.target.checked })}
            className="sr-only"
          />
          {t('appointments.filters.showCancelled')}
        </label>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div role="group" aria-label={t('appointments.filters.barber')} className="flex gap-2 overflow-x-auto sm:flex-wrap">
        <button type="button" aria-pressed={barber === ''} className={chip(barber === '')} onClick={() => onChange({ barber: '' })}>
          {t('appointments.filters.all')}
        </button>
        {own && (
          <button type="button" aria-pressed={barber === own} className={chip(barber === own)} onClick={() => onChange({ barber: own })}>
            {t('appointments.filters.mine')}
          </button>
        )}
        {others.map((b) => (
          <button key={b.id} type="button" aria-pressed={barber === b.id} className={chip(barber === b.id)} onClick={() => onChange({ barber: b.id })}>
            {b.name}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {showStatus && (
          <label className="flex items-center gap-2">
            <span className="font-medium">{t('appointments.filters.status')}</span>
            <select
              value={status}
              onChange={(event) => onChange({ status: event.target.value })}
              className="min-h-11 border border-vein/40 bg-white px-2"
            >
              <option value="">{t('appointments.filters.anyStatus')}</option>
              {STATUSES.map((value) => (
                <option key={value} value={value}>
                  {t(`status.${value}`)}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={showCancelled}
            onChange={(event) => onChange({ showCancelled: event.target.checked })}
            className="size-5 accent-wall"
          />
          {t('appointments.filters.showCancelled')}
        </label>
      </div>
    </div>
  )
}
