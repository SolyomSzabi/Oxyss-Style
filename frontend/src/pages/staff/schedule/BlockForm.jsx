import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import Notice from '../../../components/staff/Notice.jsx'
import { inputClass, primaryButton } from '../../../components/staff/styles.js'
import { shopToday } from '../../../lib/dates.js'
import { localized } from '../../../lib/format.js'
import { useAuth } from '../../../lib/staffAuth.jsx'
import { errorKey } from '../../../lib/staffErrors.js'

const CATEGORIES = ['men', 'women', 'children']

/**
 * Barbers: "I'm away from - until" with an optional reason. Admins also choose the scope
 * (whole shop or one barber) and may narrow it to one service or one category.
 */
export default function BlockForm({ barbers, services, onCreated }) {
  const { t, i18n } = useTranslation('staff')
  const { account, isAdmin, request } = useAuth()
  const lang = i18n.resolvedLanguage
  const today = shopToday()
  const [values, setValues] = useState({
    scope: 'barber',
    barber: account.barber_id,
    what: 'all',
    service: '',
    category: 'women',
    start: today,
    end: today,
    reason: '',
  })
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const [saved, setSaved] = useState(false)

  const set = (name) => (event) => setValues((v) => ({ ...v, [name]: event.target.value }))

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setSaved(false)
    if (values.end < values.start) {
      setFailure('schedule.blocks.dateOrder')
      return
    }
    const body = { start_date: values.start, end_date: values.end, reason: values.reason.trim() || null }
    if (!isAdmin) {
      body.barber_id = account.barber_id
    } else {
      if (values.scope === 'barber') body.barber_id = values.barber
      if (values.what === 'service' && values.service) body.service_id = values.service
      if (values.what === 'category') body.category = values.category
    }
    setBusy(true)
    setFailure(null)
    try {
      await request('/staff/blocks', { method: 'POST', body })
      setSaved(true)
      onCreated()
    } catch (error) {
      setFailure(errorKey(error))
    } finally {
      setBusy(false)
    }
  }

  const barberOptions = barbers ?? [{ id: account.barber_id, name: account.barber_name ?? account.username }]

  return (
    <form onSubmit={submit} method="post" className="space-y-4 border border-paper-line bg-white p-4">
      <h3 className="text-lg font-bold">{isAdmin ? t('schedule.blocks.add') : t('schedule.blocks.away')}</h3>

      {isAdmin && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="block-scope" className="font-semibold">
                {t('schedule.blocks.scope')}
              </label>
              <select id="block-scope" value={values.scope} onChange={set('scope')} className={inputClass}>
                <option value="barber">{t('schedule.blocks.scopeBarber')}</option>
                <option value="shop">{t('schedule.blocks.scopeShop')}</option>
              </select>
            </div>
            {values.scope === 'barber' && (
              <div>
                <label htmlFor="block-barber" className="font-semibold">
                  {t('schedule.blocks.barber')}
                </label>
                <select id="block-barber" value={values.barber} onChange={set('barber')} className={inputClass}>
                  {barberOptions.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="block-what" className="font-semibold">
                {t('schedule.blocks.whatLabel')}
              </label>
              <select id="block-what" value={values.what} onChange={set('what')} className={inputClass}>
                <option value="all">{t('schedule.blocks.whatAll')}</option>
                <option value="service">{t('schedule.blocks.whatService')}</option>
                <option value="category">{t('schedule.blocks.whatCategory')}</option>
              </select>
            </div>
            {values.what === 'service' && (
              <div>
                <label htmlFor="block-service" className="font-semibold">
                  {t('schedule.blocks.service')}
                </label>
                <select id="block-service" required value={values.service} onChange={set('service')} className={inputClass}>
                  <option value="" />
                  {(services ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {localized(s.name, lang)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {values.what === 'category' && (
              <div>
                <label htmlFor="block-category" className="font-semibold">
                  {t('schedule.blocks.category')}
                </label>
                <select id="block-category" value={values.category} onChange={set('category')} className={inputClass}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {t(`categories.${c}`)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="block-start" className="font-semibold">
            {t('schedule.blocks.start')}
          </label>
          <input id="block-start" type="date" required min={today} value={values.start} onChange={set('start')} className={inputClass} />
        </div>
        <div>
          <label htmlFor="block-end" className="font-semibold">
            {t('schedule.blocks.end')}
          </label>
          <input id="block-end" type="date" required min={values.start} value={values.end} onChange={set('end')} className={inputClass} />
        </div>
      </div>
      <div>
        <label htmlFor="block-reason" className="font-semibold">
          {t('schedule.blocks.reason')}
        </label>
        <input id="block-reason" type="text" maxLength={200} value={values.reason} onChange={set('reason')} className={inputClass} />
      </div>
      <Notice tone="error">{failure && t(failure)}</Notice>
      <Notice tone="success">{saved && !failure && t('common.saved')}</Notice>
      <button type="submit" disabled={busy} className={primaryButton}>
        {busy ? t('common.saving') : t('schedule.blocks.submit')}
      </button>
    </form>
  )
}
