import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import ErrorState from '../../../../components/staff/ErrorState.jsx'
import Notice from '../../../../components/staff/Notice.jsx'
import { shopNowTime, shopToday } from '../../../../lib/dates.js'
import { localized } from '../../../../lib/format.js'
import { errorKey } from '../../../../lib/staffErrors.js'
import { useApi } from '../../../../lib/useApi.js'
import { useStaffQuery } from '../../../../lib/useStaffQuery.js'
import { blocksFor, columnZones, dayRange, toMinutes } from '../../../../lib/timeline.js'
import AppointmentActions from '../AppointmentActions.jsx'
import AppointmentSheet from './AppointmentSheet.jsx'
import TimelineGrid from './TimelineGrid.jsx'
import { useNow } from './useNow.js'

const POLL_MS = 60_000

/**
 * The staff day view: one column per barber on a time grid. Loads the day's bookings,
 * breaks, blocks and services, keeps them fresh, and opens a booking in a sheet when tapped.
 * `barbers` is the active barber list (GET /barbers); `barberFilter` ('' = all) hides columns.
 * Bumping `reloadToken` reloads everything.
 */
export default function DayTimeline({ date, barbers, barberFilter, showCancelled, reloadToken = 0 }) {
  const { t, i18n } = useTranslation('staff')
  const lang = i18n.resolvedLanguage
  const now = useNow()
  const nowLocal = useMemo(() => ({ date: shopToday(now), time: shopNowTime(now) }), [now])
  const [selectedId, setSelectedId] = useState(null)

  const appointments = useStaffQuery(`/staff/appointments?from=${date}&to=${date}`, { pollMs: POLL_MS })
  const breaks = useStaffQuery(`/staff/breaks?from=${date}&to=${date}`, { pollMs: POLL_MS })
  const blocks = useStaffQuery('/staff/blocks', { pollMs: POLL_MS })
  const services = useApi('/services')

  const { reload: reloadAppointments, setData } = appointments
  const { reload: reloadBreaks } = breaks
  const { reload: reloadBlocks } = blocks
  useEffect(() => {
    if (!reloadToken) return
    reloadAppointments()
    reloadBreaks()
    reloadBlocks()
  }, [reloadToken, reloadAppointments, reloadBreaks, reloadBlocks])

  const all = appointments.data
  const items = useMemo(
    () => (all ?? []).filter((item) => showCancelled || item.status !== 'cancelled'),
    [all, showCancelled],
  )

  const columns = useMemo(() => {
    const active = barbers ?? []
    const known = new Set(active.map((b) => b.id))
    // Barbers who left but still have bookings that day get a read-only column.
    const inactive = []
    for (const item of items) {
      if (!known.has(item.barber_id) && !inactive.some((b) => b.id === item.barber_id)) {
        inactive.push({ id: item.barber_id, name: item.barber_name, inactive: true })
      }
    }
    const range = dayRange(date, items)
    const shownBlocks = blocks.data ?? []
    return {
      range,
      list: [...active, ...inactive]
        .filter((barber) => !barberFilter || barber.id === barberFilter)
        .map((barber) => ({
          barber,
          items: items.filter((item) => item.barber_id === barber.id),
          zones: columnZones({ date, barberId: barber.id, range, breaks: breaks.data ?? [], blocks: shownBlocks }),
          hints: blocksFor(date, barber.id, shownBlocks).hints.map((block) => ({
            label: block.category
              ? t(`categories.${block.category}`)
              : localized(services.data?.find((s) => s.id === block.service_id)?.name, lang) || block.service_id,
          })),
        })),
    }
  }, [barbers, items, date, barberFilter, breaks.data, blocks.data, services.data, lang, t])

  const selected = all?.find((item) => item.id === selectedId) ?? null
  const nowMinute = nowLocal.date === date ? toMinutes(nowLocal.time) : null

  return (
    <div className="space-y-3">
      {appointments.loading && <p role="status">{t('common.loading')}</p>}
      {!appointments.loading && appointments.error && !all && (
        <ErrorState error={appointments.error} onRetry={reloadAppointments} />
      )}
      {all && appointments.error && <Notice tone="error">{t(errorKey(appointments.error))}</Notice>}
      {all && items.length === 0 && <Notice>{t('appointments.empty.day')}</Notice>}

      {all && (
        <TimelineGrid
          key={date}
          date={date}
          range={columns.range}
          columns={columns.list}
          now={nowLocal}
          nowMinute={nowMinute}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
      )}

      {selected && (
        <AppointmentSheet
          key={selected.id}
          appointment={selected}
          onClose={() => setSelectedId(null)}
          actions={
            <AppointmentActions
              appointment={selected}
              onChanged={(updated) => setData((list) => list.map((x) => (x.id === updated.id ? updated : x)))}
              onStale={reloadAppointments}
            />
          }
        />
      )}
    </div>
  )
}
