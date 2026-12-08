import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'

import Notice from '../../../../components/staff/Notice.jsx'
import { inputClass, primaryButton } from '../../../../components/staff/styles.js'
import { formatDay, isIsoDate } from '../../../../lib/dates.js'
import { formatPrice, localeFor, localized } from '../../../../lib/format.js'
import { useAuth } from '../../../../lib/staffAuth.jsx'
import { errorKey } from '../../../../lib/staffErrors.js'
import { useApi } from '../../../../lib/useApi.js'
import TimeStep from '../../../booking/TimeStep.jsx'
import CustomerFields from './CustomerFields.jsx'

const SLUG = /^[a-z0-9-]{2,32}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

/** barber, date and time from the URL (a tap on an empty place in the timeline), if valid. */
function readPrefill(searchParams) {
  const barber = searchParams.get('barber')
  const date = searchParams.get('date')
  const time = searchParams.get('time')
  return {
    barber: SLUG.test(barber ?? '') ? barber : null,
    date: isIsoDate(date) ? date : null,
    time: TIME.test(time ?? '') ? time : null,
  }
}

/** Where "Back" leads: only a staff schedule address handed over by the timeline. */
function backTarget(state) {
  const from = state?.from
  return typeof from === 'string' && /^\/staff\/appointments(\?|$)/.test(from) ? from : null
}

const EMPTY_CUSTOMER = { name: '', phone: '', email: '', lang: 'ro', note: '', duration: '' }
// Server field names -> form field names, for 422 messages.
const FIELD_OF = { customer_name: 'name', customer_phone: 'phone', customer_email: 'email', note: 'note' }

/** Shorter durations offered for a service: 15 up to its duration minus 5, step 5. */
function shorterThan(minutes) {
  const options = []
  for (let m = 15; m <= minutes - 5; m += 5) options.push(m)
  return options
}

/**
 * A booking taken by phone or at the desk. Barbers book for themselves, admins pick the
 * barber. The first free slot is picked like online; there are no backdated bookings.
 */
export default function ManualBooking() {
  const { t, i18n } = useTranslation('staff')
  const { account, isAdmin, request } = useAuth()
  const navigate = useNavigate()
  const back = backTarget(useLocation().state)
  const lang = i18n.resolvedLanguage
  const locale = localeFor(lang)

  const [searchParams] = useSearchParams()
  const [prefill] = useState(() => readPrefill(searchParams))
  // Barbers always book for themselves; only an admin may start from another barber's column.
  const [barberId, setBarberId] = useState(isAdmin && prefill.barber ? prefill.barber : account.barber_id)
  const [serviceId, setServiceId] = useState('')
  const [date, setDate] = useState(prefill.date)
  const [slot, setSlot] = useState(null) // { time, price }, chosen by hand
  const [customer, setCustomer] = useState(EMPTY_CUSTOMER)
  const [fieldErrors, setFieldErrors] = useState({})
  const [failure, setFailure] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const barbers = useApi('/barbers')
  const services = useApi(`/barbers/${encodeURIComponent(barberId)}/services`)
  const service = services.data?.find((s) => s.id === serviceId) ?? null

  // The tapped time is chosen for the user when it is free on the tapped day.
  const wanted = prefill.time && date === prefill.date && barberId === (isAdmin ? prefill.barber : account.barber_id)
  const wantedSlots = useApi(
    wanted && service ? `/barbers/${encodeURIComponent(barberId)}/slots?service_id=${encodeURIComponent(service.id)}&date=${date}` : null,
  )
  const wantedSlot = wantedSlots.data?.slots.find((s) => s.time === prefill.time && s.available) ?? null
  const chosen = slot ?? wantedSlot
  const timeNotFree = Boolean(wanted && wantedSlots.data && !wantedSlot && !slot)

  function pickBarber(id) {
    setBarberId(id)
    setServiceId('')
    setDate(null)
    setSlot(null)
    setCustomer((c) => ({ ...c, duration: '' }))
  }

  function pickService(id) {
    setServiceId(id)
    setDate(prefill.date)
    setSlot(null)
    setCustomer((c) => ({ ...c, duration: '' }))
  }

  async function submit(event) {
    event.preventDefault()
    if (submitting || !service || !date || !chosen) return
    setSubmitting(true)
    setFieldErrors({})
    setFailure(null)
    try {
      const email = customer.email.trim()
      await request('/staff/appointments', {
        method: 'POST',
        body: {
          barber_id: barberId,
          service_id: service.id,
          date,
          time: chosen.time,
          customer_name: customer.name.trim(),
          customer_phone: customer.phone.trim(),
          customer_email: email || null,
          note: customer.note.trim() || null,
          lang: customer.lang,
          duration_minutes: customer.duration ? Number(customer.duration) : null,
        },
      })
      navigate(`/staff/appointments?date=${date}`, { state: { created: true } })
    } catch (error) {
      handleError(error)
      setSubmitting(false)
    }
  }

  function handleError(error) {
    if (error.status === 409) {
      // Someone took the slot: pick again, with fresh availability.
      setSlot(null)
      setReloadKey((k) => k + 1)
      setFailure('manual.slotTaken')
    } else if (error.status === 429) {
      setFailure('manual.limit')
    } else if (error.status === 422 && Array.isArray(error.detail)) {
      const found = {}
      for (const item of error.detail) {
        const name = FIELD_OF[item.loc?.at(-1)]
        if (name) found[name] = t(`manual.fieldErrors.${name}`)
      }
      setFieldErrors(found)
      setFailure(Object.keys(found).length ? null : errorKey(error))
    } else {
      setFailure(errorKey(error))
    }
  }

  const ready = Boolean(service && date && chosen)

  return (
    <section className="max-w-3xl space-y-8">
      {back && (
        <Link to={back} className="inline-flex min-h-11 items-center underline underline-offset-2">
          <span aria-hidden="true">‹&nbsp;</span>
          {t('manual.back')}
        </Link>
      )}
      <h1 className="text-3xl font-bold">{t('manual.title')}</h1>

      <form onSubmit={submit} method="post" className="space-y-8">
        <div className="space-y-5">
          <div>
            {isAdmin ? (
              <label htmlFor="manual-barber" className="font-semibold">
                {t('manual.barber')}
              </label>
            ) : (
              <span className="font-semibold">{t('manual.barber')}</span>
            )}
            {isAdmin ? (
              <select
                id="manual-barber"
                value={barberId}
                onChange={(event) => pickBarber(event.target.value)}
                className={inputClass}
              >
                {(barbers.data ?? [{ id: account.barber_id, name: account.barber_name ?? account.username }]).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            ) : (
              <p className="mt-1 min-h-11 py-2 text-lg">
                {account.barber_name ?? account.username}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="manual-service" className="font-semibold">
              {t('manual.service')}
            </label>
            <select
              id="manual-service"
              value={serviceId}
              onChange={(event) => pickService(event.target.value)}
              className={inputClass}
              disabled={services.loading}
            >
              <option value="">{t('manual.servicePick')}</option>
              {(services.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {localized(s.name, lang)} · {formatPrice(s.price, lang)} · {t('appointments.card.minutes', { count: s.duration_minutes })}
                </option>
              ))}
            </select>
            {services.error && <Notice tone="error" className="mt-2">{t(errorKey(services.error))}</Notice>}
            {services.data?.length === 0 && <p className="mt-2 text-muted">{t('manual.noServices')}</p>}
          </div>
        </div>

        {service && (
          <fieldset className="space-y-4">
            <legend className="mb-2 text-xl font-bold">{t('manual.whenTitle')}</legend>
            <TimeStep
              barberId={barberId}
              serviceId={service.id}
              date={date}
              time={chosen?.time ?? null}
              reloadKey={reloadKey}
              onSelectDate={(day) => {
                setDate(day)
                setSlot(null)
              }}
              onSelectTime={(time, price) => setSlot({ time, price })}
            />
            {timeNotFree && <Notice>{t('manual.timeNotFree')}</Notice>}
          </fieldset>
        )}

        <fieldset className="space-y-4">
          <legend className="mb-2 text-xl font-bold">{t('manual.customerTitle')}</legend>
          <CustomerFields
            values={customer}
            errors={fieldErrors}
            onChange={(name, value) => setCustomer((c) => ({ ...c, [name]: value }))}
            durations={service ? shorterThan(service.duration_minutes) : []}
          />
        </fieldset>

        <Notice tone="error">{failure && t(failure)}</Notice>

        <div className="space-y-2">
          {ready && (
            <p className="font-medium">
              {formatDay(date, locale)}, {chosen.time} · {formatPrice(chosen.price, lang)}
            </p>
          )}
          {!ready && <p className="text-muted">{t('manual.pickTime')}</p>}
          <button type="submit" disabled={!ready || submitting} className={`${primaryButton} min-h-12`}>
            {submitting ? t('manual.submitting') : t('manual.submit')}
          </button>
        </div>
      </form>
    </section>
  )
}
