import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import Notice from '../../../components/staff/Notice.jsx'
import { inputClass, primaryButton } from '../../../components/staff/styles.js'
import { shopToday } from '../../../lib/dates.js'
import { useAuth } from '../../../lib/staffAuth.jsx'
import { errorKey } from '../../../lib/staffErrors.js'

/** Adds a break for the signed-in barber (admins can pick the barber). */
export default function BreakForm({ barbers, onCreated }) {
  const { t } = useTranslation('staff')
  const { account, isAdmin, request } = useAuth()
  const [values, setValues] = useState({
    barber: account.barber_id,
    date: shopToday(),
    from: '13:00',
    to: '14:00',
    title: t('schedule.breaks.defaultName'),
  })
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const [saved, setSaved] = useState(false)

  const set = (name) => (event) => setValues((v) => ({ ...v, [name]: event.target.value }))

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setSaved(false)
    if (values.to <= values.from) {
      setFailure('schedule.breaks.timeOrder')
      return
    }
    setBusy(true)
    setFailure(null)
    try {
      await request('/staff/breaks', {
        method: 'POST',
        body: {
          barber_id: values.barber,
          date: values.date,
          start_time: values.from,
          end_time: values.to,
          title: values.title.trim(),
        },
      })
      setSaved(true)
      onCreated()
    } catch (error) {
      setFailure(errorKey(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} method="post" className="space-y-4 border border-paper-line bg-white p-4">
      <h3 className="text-lg font-bold">{t('schedule.breaks.add')}</h3>
      {isAdmin && (
        <div>
          <label htmlFor="break-barber" className="font-semibold">
            {t('schedule.breaks.barber')}
          </label>
          <select id="break-barber" value={values.barber} onChange={set('barber')} className={inputClass}>
            {(barbers ?? [{ id: account.barber_id, name: account.barber_name ?? account.username }]).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="break-date" className="font-semibold">
            {t('schedule.breaks.date')}
          </label>
          <input id="break-date" type="date" required min={shopToday()} value={values.date} onChange={set('date')} className={inputClass} />
        </div>
        <div>
          <label htmlFor="break-from" className="font-semibold">
            {t('schedule.breaks.from')}
          </label>
          <input id="break-from" type="time" required step={300} value={values.from} onChange={set('from')} className={inputClass} />
        </div>
        <div>
          <label htmlFor="break-to" className="font-semibold">
            {t('schedule.breaks.to')}
          </label>
          <input id="break-to" type="time" required step={300} value={values.to} onChange={set('to')} className={inputClass} />
        </div>
      </div>
      <div>
        <label htmlFor="break-title" className="font-semibold">
          {t('schedule.breaks.name')}
        </label>
        <input id="break-title" type="text" required maxLength={80} value={values.title} onChange={set('title')} className={inputClass} />
      </div>
      <Notice tone="error">{failure && t(failure)}</Notice>
      <Notice tone="success">{saved && !failure && t('common.saved')}</Notice>
      <button type="submit" disabled={busy} className={primaryButton}>
        {busy ? t('common.saving') : t('schedule.breaks.submit')}
      </button>
    </form>
  )
}
