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
import AppointmentList from './AppointmentList.jsx'
import AppointmentWeek from './AppointmentWeek.jsx'
import DayStrip from './DayStrip.jsx'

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
  const days = params.view === 'week' ? weekDays(params.date) : [params.date]
  const range = `from=${days[0]}&to=${days[days.length - 1]}`
  const barberQuery = params.barber ? `&barber_id=${encodeURIComponent(params.barber)}` : ''
  const { data, error, loading, reload, setData } = useStaffQuery(`/staff/appointments?${range}${barberQuery}`, {
    pollMs: POLL_MS,
  })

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
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">{t('appointments.title')}</h1>
        <button type="button" className={secondaryButton} onClick={reload}>
          {t('common.refresh')}
        </button>
      </div>

      <div role="group" aria-label={t('appointments.view.label')} className="flex">
        {['day', 'week'].map((view) => (
          <button
            key={view}
            type="button"
            aria-pressed={params.view === view}
            onClick={() => update({ view })}
            className={`min-h-11 flex-1 border border-wall px-5 font-medium transition-colors sm:flex-none ${
              params.view === view ? 'bg-wall text-bone' : 'bg-white hover:bg-marble-shade'
            }`}
          >
            {t(`appointments.view.${view}`)}
          </button>
        ))}
      </div>
      <DayStrip
        date={params.date}
        step={params.view === 'week' ? 7 : 1}
        onChange={(date) => update({ date })}
        onPick={(date) => update({ date, view: 'day' })}
      />
      <AppointmentFilters barbers={barbers.data} {...params} onChange={update} />

      {created && <Notice tone="success">{t('appointments.created')}</Notice>}
      {loading && <p role="status">{t('common.loading')}</p>}
      {!loading && error && !data && <ErrorState error={error} onRetry={reload} />}
      {data && error && <Notice tone="error">{t(errorKey(error))}</Notice>}
      {data && items.length === 0 && (
        <EmptyState>
          {data.length === 0
            ? t(params.view === 'week' ? 'appointments.empty.week' : 'appointments.empty.day')
            : t('appointments.empty.filtered')}
        </EmptyState>
      )}
      {data && items.length > 0 && params.view === 'day' && (
        <AppointmentList items={items} renderActions={renderActions} />
      )}
      {data && items.length > 0 && params.view === 'week' && (
        <AppointmentWeek days={days} items={items} renderActions={renderActions} />
      )}
    </section>
  )
}
