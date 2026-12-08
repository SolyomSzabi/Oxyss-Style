import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import Notice from '../../../components/staff/Notice.jsx'
import { inputClass, primaryButton } from '../../../components/staff/styles.js'
import { formatPrice, localized } from '../../../lib/format.js'
import { parseDuration, parsePrice } from '../../../lib/offerInput.js'
import { useAuth } from '../../../lib/staffAuth.jsx'
import { errorKey } from '../../../lib/staffErrors.js'

/**
 * One service for one barber. `offer` is the barber's current offer (or null). A value
 * equal to the service default is shown empty; empty is sent as null (= default).
 */
export default function OfferRow({ service, offer, barberId, onChanged }) {
  const { t, i18n } = useTranslation('staff')
  const { request } = useAuth()
  const lang = i18n.resolvedLanguage
  const own = (value, standard) => (offer && value !== standard ? String(value) : '')
  const initial = {
    offered: offer !== null,
    price: own(offer?.price, service.price),
    duration: own(offer?.duration_minutes, service.duration_minutes),
  }
  const [values, setValues] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const dirty = JSON.stringify(values) !== JSON.stringify(initial)
  const id = `offer-${service.id}`

  async function save() {
    setFailure(null)
    const base = `/staff/barbers/${encodeURIComponent(barberId)}/offers/${encodeURIComponent(service.id)}`
    let call
    if (!values.offered) {
      if (!offer) return
      call = { method: 'DELETE' }
    } else {
      const price = parsePrice(values.price)
      const duration = parseDuration(values.duration)
      if (price === undefined || duration === undefined) {
        setFailure('offers.invalid')
        return
      }
      call = {
        method: 'PUT',
        body: {
          price: price === service.price ? null : price,
          duration_minutes: duration === service.duration_minutes ? null : duration,
        },
      }
    }
    setBusy(true)
    try {
      await request(base, call)
      onChanged()
    } catch (error) {
      setFailure(errorKey(error))
      if (error.status === 404 || error.status === 409) onChanged()
    } finally {
      setBusy(false)
    }
  }

  const set = (name) => (event) => setValues((v) => ({ ...v, [name]: event.target.value }))

  return (
    <li className="space-y-3 border border-paper-line bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            checked={values.offered}
            onChange={(event) => setValues((v) => ({ ...v, offered: event.target.checked }))}
            className="size-5 accent-ink"
            aria-label={`${t('offers.offered')}: ${localized(service.name, lang)}`}
          />
          <span className="text-lg font-semibold">{localized(service.name, lang)}</span>
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-price`} className="text-sm font-medium">
            {t('offers.price')}
          </label>
          <input
            id={`${id}-price`}
            type="text"
            inputMode="decimal"
            disabled={!values.offered}
            value={values.price}
            onChange={set('price')}
            placeholder={t('offers.default', { value: formatPrice(service.price, lang) })}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor={`${id}-duration`} className="text-sm font-medium">
            {t('offers.duration')}
          </label>
          <input
            id={`${id}-duration`}
            type="text"
            inputMode="numeric"
            disabled={!values.offered}
            value={values.duration}
            onChange={set('duration')}
            placeholder={t('offers.default', { value: service.duration_minutes })}
            className={inputClass}
          />
        </div>
      </div>
      <Notice tone="error">{failure && t(failure)}</Notice>
      <button type="button" disabled={!dirty || busy} onClick={save} className={primaryButton}>
        {busy ? t('common.saving') : t('offers.save')}
      </button>
    </li>
  )
}
