import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import EmptyState from '../../../components/staff/EmptyState.jsx'
import ErrorState from '../../../components/staff/ErrorState.jsx'
import Notice from '../../../components/staff/Notice.jsx'
import { secondaryButton } from '../../../components/staff/styles.js'
import { filterAppointments, sortAppointments } from '../../../lib/appointmentList.js'
import { isIsoDate, shopToday } from '../../../lib/dates.js'
import { errorKey } from '../../../lib/staffErrors.js'
import { useApi } from '../../../lib/useApi.js'
import { useStaffQuery } from '../../../lib/useStaffQuery.js'
import AppointmentActions from './AppointmentActions.jsx'
import AppointmentFilters from './AppointmentFilters.jsx'
import AppointmentList from './AppointmentList.jsx'
import DayStrip from './DayStrip.jsx'

const POLL_MS = 60_000
const SLUG = /^[a-z0-9-]{2,32}$/

/** Reads the filters from the URL, so a page can be shared, reloaded and gone back to. */
function readParams(searchParams) {
  const date = searchParams.get('date')
  const barber = searchParams.get('barber') ?? ''
  const status = searchParams.get('status') ?? ''
  return {
    date: isIsoDate(date) ? date : shopToday(),
    barber: SLUG.test(barber) ? barber : '',
    status: ['pending', 'confirmed', 'completed', 'no_show', 'cancelled'].includes(status) ? status : '',
    showCancelled: searchParams.get('cancelled') === '1',
  }
}

export default function Appointments() {
  const { t } = useTranslation('staff')
  const [searchParams, setSearchParams] = useSearchParams()
  const params = readParams(searchParams)

  function update(changes) {
    const next = { ...params, ...changes }
    const query = new URLSearchParams()
    if (next.date !== shopToday()) query.set('date', next.date)
    if (next.barber) query.set('barber', next.barber)
    if (next.status) query.set('status', next.status)
    if (next.showCancelled) query.set('cancelled', '1')
    setSearchParams(query, { replace: true })
  }

  const barbers = useApi('/barbers')
  const range = `from=${params.date}&to=${params.date}`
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

      <DayStrip date={params.date} onChange={(date) => update({ date })} />
      <AppointmentFilters barbers={barbers.data} {...params} onChange={update} />

      {loading && <p role="status">{t('common.loading')}</p>}
      {!loading && error && !data && <ErrorState error={error} onRetry={reload} />}
      {data && error && <Notice tone="error">{t(errorKey(error))}</Notice>}
      {data && items.length === 0 && (
        <EmptyState>{data.length === 0 ? t('appointments.empty.day') : t('appointments.empty.filtered')}</EmptyState>
      )}
      {data && items.length > 0 && <AppointmentList items={items} renderActions={renderActions} />}
    </section>
  )
}
