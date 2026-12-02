import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import Notice from '../../../components/staff/Notice.jsx'
import { inputClass, primaryButton, secondaryButton } from '../../../components/staff/styles.js'
import { parseDuration, parsePrice } from '../../../lib/offerInput.js'
import { patchDiff } from '../../../lib/patchDiff.js'
import { useAuth } from '../../../lib/staffAuth.jsx'
import { errorKey } from '../../../lib/staffErrors.js'

const LANGS = ['ro', 'hu', 'en']
const CATEGORIES = ['men', 'women', 'children']
const ID = /^[a-z0-9-]{2,32}$/

const priceText = (value) => (value === null || value === undefined ? '' : String(value))

/** Creates a service (service = null) or edits one; an edit sends only the changed fields. */
export default function ServiceForm({ service, onSaved, onCancel }) {
  const { t } = useTranslation('staff')
  const { request } = useAuth()
  const creating = service === null
  const [values, setValues] = useState({
    id: '',
    category: service?.category ?? 'men',
    duration: String(service?.duration_minutes ?? 30),
    base_price: priceText(service?.base_price),
    after_hours_price: priceText(service?.after_hours_price),
    sort_order: String(service?.sort_order ?? 0),
    active: service?.active ?? true,
    ...Object.fromEntries(LANGS.map((l) => [`name_${l}`, service?.name?.[l] ?? ''])),
    ...Object.fromEntries(LANGS.map((l) => [`description_${l}`, service?.description?.[l] ?? ''])),
  })
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const [errors, setErrors] = useState({})

  const set = (name) => (event) => setValues((v) => ({ ...v, [name]: event.target.value }))

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const found = {}
    if (creating && !ID.test(values.id)) found.id = t('admin.common.idHint')
    const name = Object.fromEntries(LANGS.map((l) => [l, values[`name_${l}`].trim()]))
    if (LANGS.some((l) => !name[l])) found.name = t('admin.services.nameRequired')
    const texts = Object.fromEntries(LANGS.map((l) => [l, values[`description_${l}`].trim()]))
    const filled = LANGS.filter((l) => texts[l]).length
    if (filled !== 0 && filled !== 3) found.description = t('admin.services.descriptionAll')
    const duration = parseDuration(values.duration)
    const basePrice = parsePrice(values.base_price)
    const afterHours = parsePrice(values.after_hours_price)
    if (!duration || basePrice === null || basePrice === undefined || afterHours === undefined) {
      found.numbers = t('admin.services.invalidNumbers')
    }
    const order = Number(values.sort_order)
    if (!Number.isInteger(order) || order < 0 || order > 1000) found.sort_order = t('errors.invalid')
    setErrors(found)
    if (Object.keys(found).length) return

    const next = {
      name,
      description: filled === 3 ? texts : null,
      category: values.category,
      duration_minutes: duration,
      base_price: basePrice,
      after_hours_price: afterHours,
      sort_order: order,
      active: values.active,
    }
    setBusy(true)
    setFailure(null)
    try {
      if (creating) {
        const body = { id: values.id, name, category: next.category, duration_minutes: duration, base_price: basePrice, sort_order: order }
        if (next.description) body.description = next.description
        if (afterHours !== null) body.after_hours_price = afterHours
        await request('/staff/services', { method: 'POST', body })
      } else {
        const changes = patchDiff(service, next, Object.keys(next))
        if (Object.keys(changes).length === 0) {
          setFailure('admin.common.noChanges')
          setBusy(false)
          return
        }
        await request(`/staff/services/${encodeURIComponent(service.id)}`, { method: 'PATCH', body: changes })
      }
      onSaved()
    } catch (error) {
      setFailure(creating && error.status === 409 ? 'admin.common.exists' : errorKey(error))
      setBusy(false)
    }
  }

  const fieldError = (name) => errors[name] && <p className="mt-1 text-sm text-neon-hover">{errors[name]}</p>

  return (
    <form onSubmit={submit} method="post" className="space-y-4 border border-wall bg-white p-4">
      <h2 className="text-xl font-bold">{creating ? t('admin.services.new') : service.name.ro}</h2>
      {creating && (
        <div>
          <label htmlFor="service-id" className="font-semibold">
            {t('admin.common.id')}
          </label>
          <input id="service-id" required maxLength={32} value={values.id} onChange={set('id')} aria-describedby="service-id-hint" className={inputClass} />
          <p id="service-id-hint" className={`mt-1 text-sm ${errors.id ? 'text-neon-hover' : 'text-vein'}`}>
            {t('admin.common.idHint')}
          </p>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        {LANGS.map((l) => (
          <div key={l}>
            <label htmlFor={`service-name-${l}`} className="font-semibold">
              {t('admin.services.name', { lang: l.toUpperCase() })}
            </label>
            <input id={`service-name-${l}`} required maxLength={80} value={values[`name_${l}`]} onChange={set(`name_${l}`)} className={inputClass} />
          </div>
        ))}
      </div>
      {fieldError('name')}
      <div className="grid gap-4 md:grid-cols-3">
        {LANGS.map((l) => (
          <div key={l}>
            <label htmlFor={`service-desc-${l}`} className="font-semibold">
              {t('admin.services.description', { lang: l.toUpperCase() })}
            </label>
            <textarea id={`service-desc-${l}`} rows={3} maxLength={500} value={values[`description_${l}`]} onChange={set(`description_${l}`)} className={`${inputClass} py-2`} />
          </div>
        ))}
      </div>
      {fieldError('description')}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="service-category" className="font-semibold">
            {t('admin.services.category')}
          </label>
          <select id="service-category" value={values.category} onChange={set('category')} className={inputClass}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`categories.${c}`)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="service-duration" className="font-semibold">
            {t('admin.services.duration')}
          </label>
          <input id="service-duration" inputMode="numeric" value={values.duration} onChange={set('duration')} className={inputClass} />
        </div>
        <div>
          <label htmlFor="service-base" className="font-semibold">
            {t('admin.services.basePrice')}
          </label>
          <input id="service-base" inputMode="decimal" value={values.base_price} onChange={set('base_price')} className={inputClass} />
        </div>
        <div>
          <label htmlFor="service-after" className="font-semibold">
            {t('admin.services.afterHoursPrice')}
          </label>
          <input id="service-after" inputMode="decimal" value={values.after_hours_price} onChange={set('after_hours_price')} className={inputClass} />
        </div>
        <div>
          <label htmlFor="service-order" className="font-semibold">
            {t('admin.common.sortOrder')}
          </label>
          <input id="service-order" inputMode="numeric" value={values.sort_order} onChange={set('sort_order')} className={`${inputClass} max-w-32`} />
          {fieldError('sort_order')}
        </div>
      </div>
      {fieldError('numbers')}
      {!creating && (
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={values.active}
            onChange={(event) => setValues((v) => ({ ...v, active: event.target.checked }))}
            className="size-5 accent-wall"
          />
          {t('admin.common.active')}
        </label>
      )}
      <Notice tone="error">{failure && t(failure)}</Notice>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy ? t('common.saving') : t('admin.services.save')}
        </button>
        <button type="button" onClick={onCancel} className={secondaryButton}>
          {t('admin.common.cancel')}
        </button>
      </div>
    </form>
  )
}
