import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useSearchParams } from 'react-router'

import EmptyState from '../../../components/staff/EmptyState.jsx'
import ErrorState from '../../../components/staff/ErrorState.jsx'
import Notice from '../../../components/staff/Notice.jsx'
import { secondaryButton } from '../../../components/staff/styles.js'
import { filterAppointments, sortAppointments } from '../../../lib/appointmentList.js'
import { isIsoDate, shopToday, weekDays } from '../../../lib/dates.js'
import { errorKey } from '../../../lib/staffErrors.js'
import { useApi } from '../../../lib/useApi.js'
import { useStaffQuery } from '../../../lib/useStaffQuery.js'
import AppointmentActions from './AppointmentActions.jsx'
import AppointmentFilters from './AppointmentFilters.jsx'
import AppointmentWeek from './AppointmentWeek.jsx'
import DayBar from './DayBar.jsx'
import DayStrip from './DayStrip.jsx'
import DayTimeline from './timeline/DayTimeline.jsx'

const POLL_MS = 60_000
const SLUG = /^[a-z0-9-]{2,32}$/

/** Reads the filters from the URL, so a page can be shared, reloaded and gone back to. */
function readParams(searchParams) {
  const date = searchParams.get('date')
  const barber = searchParams.get('barber') ?? ''
  const status = searchParams.get('status') ?? ''
  return {
    view: searchParams.get('view') === 'week' ? 'week' : 'day',
    date: isIsoDate(date) ? date : shopToday(),
    barber: SLUG.test(barber) ? barber : '',
    status: ['pending', 'confirmed', 'completed', 'no_show', 'cancelled'].includes(status) ? status : '',
    showCancelled: searchParams.get('cancelled') === '1',
  }
}

export default function Appointments() {
  const { t } = useTranslation('staff')
  const [searchParams, setSearchParams] = useSearchParams()
  const created = useLocation().state?.created === true
  const params = readParams(searchParams)

  function update(changes) {
    const next = { ...params, ...changes }
    const query = new URLSearchParams()
    if (next.view === 'week') query.set('view', 'week')
    if (next.date !== shopToday()) query.set('date', next.date)
    if (next.barber) query.set('barber', next.barber)
    if (next.status) query.set('status', next.status)
    if (next.showCancelled) query.set('cancelled', '1')
    setSearchParams(query, { replace: true })
  }

  const barbers = useApi('/barbers')
  const [reloadToken, setReloadToken] = useState(0)
  const week = params.view === 'week'
  const days = weekDays(params.date)
  const barberQuery = params.barber ? `&barber_id=${encodeURIComponent(params.barber)}` : ''
  // The day view loads its own data (DayTimeline); only the week view is fetched here.
  const { data, error, loading, reload, setData } = useStaffQuery(
    week ? `/staff/appointments?from=${days[0]}&to=${days[6]}${barberQuery}` : null,
    { pollMs: POLL_MS },
  )

  const items = data
    ? sortAppointments(filterAppointments(data, { status: params.status, showCancelled: params.showCancelled }))
    : []

  function renderActions(item) {
    return (
      <AppointmentActions
        appointment={item}
        onChanged={(updated) => setData((list) => list.map((x) => (x.id === updated.id ? updated : x)))}
        onStale={reload}
      />
    )
  }

  return (
    <section className="space-y-3 md:space-y-5">
      <div className="flex items-center gap-2 md:flex-wrap md:justify-between md:gap-3">
        <h1 className="sr-only text-3xl font-bold md:not-sr-only">{t('appointments.title')}</h1>
        <div role="group" aria-label={t('appointments.view.label')} className="flex flex-1 md:order-last md:flex-none">
          {['day', 'week'].map((view) => (
            <button
              key={view}
              type="button"
              aria-pressed={params.view === view}
              onClick={() => update({ view })}
              className={`min-h-11 flex-1 border border-wall px-5 font-medium transition-colors md:flex-none ${
                params.view === view ? 'bg-wall text-bone' : 'bg-white hover:bg-marble-shade'
              }`}
            >
              {t(`appointments.view.${view}`)}
            </button>
          ))}
        </div>
        <button type="button" className={secondaryButton} onClick={week ? reload : () => setReloadToken((n) => n + 1)}>
          {t('common.refresh')}
        </button>
      </div>

      {week ? (
        <DayStrip date={params.date} step={7} onChange={(date) => update({ date })} onPick={(date) => update({ date, view: 'day' })} />
      ) : (
        <DayBar date={params.date} onChange={(date) => update({ date })} />
      )}
      <AppointmentFilters barbers={barbers.data} {...params} showStatus={week} onChange={update} />

      {created && <Notice tone="success">{t('appointments.created')}</Notice>}

      {!week && !barbers.loading && (
        <DayTimeline
          date={params.date}
          barbers={barbers.data ?? []}
          barberFilter={params.barber}
          showCancelled={params.showCancelled}
          reloadToken={reloadToken}
        />
      )}

      {week && loading && <p role="status">{t('common.loading')}</p>}
      {week && !loading && error && !data && <ErrorState error={error} onRetry={reload} />}
      {week && data && error && <Notice tone="error">{t(errorKey(error))}</Notice>}
      {week && data && items.length === 0 && (
        <EmptyState>{data.length === 0 ? t('appointments.empty.week') : t('appointments.empty.filtered')}</EmptyState>
      )}
      {week && data && items.length > 0 && <AppointmentWeek days={days} items={items} renderActions={renderActions} />}
    </section>
  )
}
