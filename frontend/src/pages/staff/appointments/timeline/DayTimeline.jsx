import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import CategoryLegend from '../../../../components/staff/CategoryLegend.tsx'
import DaySummary from '../../../../components/staff/DaySummary.tsx'
import ErrorState from '../../../../components/staff/ErrorState.jsx'
import Toast from '../../../../components/staff/Toast.jsx'
import { categoryOf, timing } from '../../../../lib/categories.ts'
import { shopNowTime, shopToday } from '../../../../lib/dates.ts'
import { daySummary } from '../../../../lib/daySummary.ts'
import { localized } from '../../../../lib/format.ts'
import { postMove } from '../../../../lib/moveRequest.ts'
import { afterHoursAllowed, canDrag, canDrop, dropTargets } from '../../../../lib/moveRules.js'
import { useAuth } from '../../../../lib/staffAuth.tsx'
import { errorKey, moveErrorKey } from '../../../../lib/staffErrors.js'
import { blocksFor, columnZones, dayRange, toMinutes, toTime } from '../../../../lib/timeline.js'
import { useApi } from '../../../../lib/useApi.ts'
import { useBarberOffers } from '../../../../lib/useBarberOffers.ts'
import { useStaffQuery } from '../../../../lib/useStaffQuery.ts'
import AppointmentActions from '../AppointmentActions.jsx'
import AppointmentSheet from './AppointmentSheet.jsx'
import MoveConfirmBar from './MoveConfirmBar.jsx'
import DayOffSheet from './DayOffSheet.jsx'
import MoveForm from './MoveForm.jsx'
import SlotSheet from './SlotSheet.jsx'
import TimelineGrid from './TimelineGrid.jsx'
import { useNow } from './useNow.js'
import { useTimelineDrag } from './useTimelineDrag.js'

const POLL_MS = 60_000
// A failed save keeps the bar open for a retry only when nothing says the data is outdated.
const STALE_STATUSES = [403, 404, 409]
const MOVE_LIMIT = 'errors.moveLimit'
const QUARTER = 15
// The drag hint is shown until the first successful drag on this view. Kept in component
// state on purpose: the cookie policy lists everything the site stores in the browser.

/**
 * The staff day view: one column per barber on a time grid. Loads the day's bookings,
 * breaks, blocks and services, keeps them fresh, opens a booking in a sheet when tapped and
 * lets staff drag a booking to another time (or, for admins, another barber). A drop only
 * asks "Move to ...? Save / Cancel"; nothing is saved before Save.
 * `barbers` is the active barber list (GET /barbers); `barberFilter` ('' = all) hides columns.
 * Bumping `reloadToken` reloads everything.
 */
export default function DayTimeline({ date, barbers, barberFilter, showCancelled, reloadToken = 0 }) {
  const { t, i18n } = useTranslation('staff')
  const lang = i18n.resolvedLanguage
  const { account, request } = useAuth()
  const now = useNow()
  const nowLocal = useMemo(() => ({ date: shopToday(now), time: shopNowTime(now) }), [now])
  const [selectedId, setSelectedId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(null)
  const [message, setMessage] = useState(null)
  const [dayOff, setDayOff] = useState(null) // the barber whose column header was tapped
  const [slot, setSlot] = useState(null) // an empty place somebody tapped: { barber, minute }
  const [hintDone, setHintDone] = useState(false)

  const scrollRef = useRef(null)
  const contextRef = useRef({})
  const drag = useTimelineDrag({ scrollRef, contextRef })
  // No refetching under the user's finger, while a move waits for Save, or while it saves.
  const pollMs = drag.state || saving ? null : POLL_MS

  const appointments = useStaffQuery(`/staff/appointments?from=${date}&to=${date}`, { pollMs })
  const breaks = useStaffQuery(`/staff/breaks?from=${date}&to=${date}`, { pollMs })
  const blocks = useStaffQuery('/staff/blocks', { pollMs })
  const services = useApi('/services')
  const offers = useBarberOffers(barbers, account?.is_admin === true)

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

  const view = useMemo(() => {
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

  // Only once everything that takes up time is known, so the free time does not jump.
  const summary =
    all && breaks.data && blocks.data
      ? daySummary({
          date,
          now: nowLocal,
          barberIds: view.list.map(({ barber }) => barber.id),
          appointments: all,
          breaks: breaks.data,
          blocks: blocks.data,
        })
      : null

  const rules = useMemo(
    () => ({
      account,
      now: nowLocal,
      appointments: all ?? [],
      breaks: breaks.data ?? [],
      blocks: blocks.data ?? [],
      services: services.data ?? [],
      offers,
      activeBarbers: new Set((barbers ?? []).map((b) => b.id)),
    }),
    [account, nowLocal, all, breaks.data, blocks.data, services.data, offers, barbers],
  )

  // The drag code reads this when a pointer event happens, never during render.
  useEffect(() => {
    contextRef.current = {
      range: view.range,
      date,
      canDrop: (appointment, target) => canDrop(appointment, target, rules),
    }
  })

  function dragPropsFor(appointment) {
    if (!canDrag(appointment, account, nowLocal)) return { 'data-draggable': 'false' }
    const props = drag.dragPropsFor(appointment)
    return {
      ...props,
      onPointerDown: (event) => {
        setMessage(null)
        props.onPointerDown(event)
      },
    }
  }

  const dragging = drag.state
  const highlights = {}
  if (dragging) for (const id of dropTargets(dragging.appointment, rules)) highlights[id] = 'ok'

  const say = (tone, key) => setMessage({ tone, key, id: Date.now() })

  // Breaks and days off are for the own barber; an admin may add them for anyone.
  const managesTime = (barber) => account.is_admin || barber.id === account.barber_id
  const canTapHeader = (barber) => !barber.inactive && managesTime(barber)

  /** A tap on an empty place: offer to add a booking, and in the own column (admins: in any) a break. */
  function tapEmpty(barber, rawMinute) {
    if (dragging || barber.inactive) return
    const minute = Math.floor(rawMinute / QUARTER) * QUARTER
    const text = `${date} ${toTime(minute)}`
    if (text <= `${nowLocal.date} ${nowLocal.time}`) return // in the past
    if (minute < view.range.start || minute >= view.range.end) return
    setSlot({ barber, minute })
  }

  function select(id) {
    if (!dragging) setSelectedId(id)
  }

  /** The server's answer to a move: put it in place (or off this day), and say so. */
  function applyMoved(updated) {
    setData((list) =>
      updated.date === date ? list.map((x) => (x.id === updated.id ? updated : x)) : list.filter((x) => x.id !== updated.id),
    )
    say('success', updated.customer_email ? 'appointments.move.doneEmail' : 'appointments.move.done')
    setSelectedId(null)
  }

  function cancelMove() {
    drag.cancel()
    setSaveError(null)
  }

  async function saveMove() {
    const { appointment, target } = dragging
    setSaving(true)
    setSaveError(null)
    try {
      const updated = await postMove(request, appointment, {
        barberId: target.barberId,
        date: target.date,
        time: toTime(target.minute),
      })
      applyMoved(updated)
      setHintDone(true)
      drag.cancel()
    } catch (error) {
      if (STALE_STATUSES.includes(error.status)) {
        // Somebody changed things (or the rights changed): show what is really there.
        reloadAppointments()
        reloadBreaks()
        reloadBlocks()
        say('error', errorKey(error))
        drag.cancel()
      } else if (moveErrorKey(error) === MOVE_LIMIT) {
        // Trying again is pointless for an hour: put the booking back and say why.
        say('error', MOVE_LIMIT)
        drag.cancel()
      } else {
        setSaveError(errorKey(error)) // e.g. no connection: the bar stays for a retry
      }
    } finally {
      setSaving(false)
    }
  }

  const selected = all?.find((item) => item.id === selectedId) ?? null
  const nowMinute = nowLocal.date === date ? toMinutes(nowLocal.time) : null
  const barberName = dragging ? view.list.find((c) => c.barber.id === dragging.target.barberId)?.barber.name : ''

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {appointments.loading && <p role="status">{t('common.loading')}</p>}
      {!appointments.loading && appointments.error && !all && (
        <ErrorState error={appointments.error} onRetry={reloadAppointments} />
      )}
      {all && appointments.error && (
        <Toast key={String(appointments.error.status)} tone="error">
          {t(errorKey(appointments.error))}
        </Toast>
      )}
      {message && !dragging && (
        <Toast key={message.id} tone={message.tone}>
          {t(message.key)}
        </Toast>
      )}
      {all && items.length === 0 && <Toast key={date}>{t('appointments.empty.day')}</Toast>}

      {all && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-1">
          {summary && <DaySummary summary={summary} showRevenue={account?.is_admin || barberFilter === account?.barber_id} />}
          <CategoryLegend />
        </div>
      )}
      {all && (
        <TimelineGrid
          key={date}
          date={date}
          range={view.range}
          columns={view.list}
          now={nowLocal}
          nowMinute={nowMinute}
          selectedId={selectedId}
          liftedId={dragging?.appointment.id}
          dragPropsFor={dragPropsFor}
          ghost={dragging}
          highlights={highlights}
          categoryOf={(appointment) => categoryOf(appointment, services.data)}
          scrollRef={scrollRef}
          onSelect={select}
          onEmptyTap={tapEmpty}
          canTapHeader={canTapHeader}
          onHeaderTap={setDayOff}
        />
      )}
      {all && !hintDone && <p className="shrink-0 truncate text-xs text-muted">{t('appointments.move.hint')}</p>}

      {dragging?.phase === 'confirm' && (
        <MoveConfirmBar
          time={toTime(dragging.target.minute)}
          barber={barberName}
          saving={saving}
          error={saveError}
          onSave={saveMove}
          onCancel={cancelMove}
        />
      )}

      {dayOff && (
        <DayOffSheet
          barber={dayOff}
          date={date}
          blocks={blocks.data ?? []}
          appointments={all ?? []}
          onClose={() => setDayOff(null)}
          onDone={(key) => {
            setDayOff(null)
            reloadBlocks()
            say('success', key)
          }}
        />
      )}

      {slot && (
        <SlotSheet
          slot={slot}
          canAddBreak={managesTime(slot.barber)}
          date={date}
          range={view.range}
          breaks={breaks.data ?? []}
          appointments={all ?? []}
          onClose={() => setSlot(null)}
          onBreakAdded={() => {
            setSlot(null)
            reloadBreaks()
            say('success', 'appointments.timeline.slot.breakAdded')
          }}
        />
      )}

      {selected && (
        <AppointmentSheet
          key={selected.id}
          appointment={selected}
          category={categoryOf(selected, services.data)}
          when={timing(selected, nowLocal)}
          onClose={() => setSelectedId(null)}
          actions={
            <>
              <AppointmentActions
                appointment={selected}
                onChanged={(updated) => setData((list) => list.map((x) => (x.id === updated.id ? updated : x)))}
                onStale={reloadAppointments}
              />
              <MoveForm
                appointment={selected}
                barbers={barbers}
                offers={offers}
                afterHours={afterHoursAllowed(selected, services.data)}
                onMoved={applyMoved}
                onStale={reloadAppointments}
              />
            </>
          }
        />
      )}
    </div>
  )
}
