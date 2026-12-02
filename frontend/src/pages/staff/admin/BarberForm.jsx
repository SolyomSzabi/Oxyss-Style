import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import Notice from '../../../components/staff/Notice.jsx'
import { inputClass, primaryButton, secondaryButton } from '../../../components/staff/styles.js'
import { patchDiff } from '../../../lib/patchDiff.js'
import { useAuth } from '../../../lib/staffAuth.jsx'
import { errorKey } from '../../../lib/staffErrors.js'

const ID = /^[a-z0-9-]{2,32}$/

/** Creates a barber (barber = null) or edits one; an edit sends only the changed fields. */
export default function BarberForm({ barber, onSaved, onCancel }) {
  const { t } = useTranslation('staff')
  const { account, request } = useAuth()
  const creating = barber === null
  const own = !creating && barber.id === account.barber_id
  const [values, setValues] = useState({
    id: '',
    name: barber?.name ?? '',
    image_url: barber?.image_url ?? '',
    sort_order: String(barber?.sort_order ?? 0),
    active: barber?.active ?? true,
  })
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const [errors, setErrors] = useState({})

  const set = (name) => (event) => setValues((v) => ({ ...v, [name]: event.target.value }))

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const found = {}
    const image = values.image_url.trim()
    if (creating && !ID.test(values.id)) found.id = t('admin.common.idHint')
    if (image && !/^https:\/\//i.test(image)) found.image_url = t('admin.barbers.imageInvalid')
    const order = Number(values.sort_order)
    if (!Number.isInteger(order) || order < 0 || order > 1000) found.sort_order = t('errors.invalid')
    setErrors(found)
    if (Object.keys(found).length) return

    const next = { name: values.name.trim(), image_url: image || null, sort_order: order, active: values.active }
    setBusy(true)
    setFailure(null)
    try {
      if (creating) {
        await request('/staff/barbers', {
          method: 'POST',
          body: { id: values.id, name: next.name, sort_order: order, ...(image ? { image_url: image } : {}) },
        })
      } else {
        const changes = patchDiff(barber, next, ['name', 'image_url', 'sort_order', 'active'])
        if (Object.keys(changes).length === 0) {
          setFailure('admin.common.noChanges')
          setBusy(false)
          return
        }
        await request(`/staff/barbers/${encodeURIComponent(barber.id)}`, { method: 'PATCH', body: changes })
      }
      onSaved()
    } catch (error) {
      setFailure(creating && error.status === 409 ? 'admin.common.exists' : errorKey(error))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} method="post" className="space-y-4 border border-wall bg-white p-4">
      <h2 className="text-xl font-bold">{creating ? t('admin.barbers.new') : barber.name}</h2>
      {creating && (
        <div>
          <label htmlFor="barber-id" className="font-semibold">
            {t('admin.common.id')}
          </label>
          <input id="barber-id" required maxLength={32} value={values.id} onChange={set('id')} aria-invalid={errors.id ? true : undefined} aria-describedby="barber-id-hint" className={inputClass} />
          <p id="barber-id-hint" className={`mt-1 text-sm ${errors.id ? 'text-neon-hover' : 'text-vein'}`}>
            {t('admin.common.idHint')}
          </p>
        </div>
      )}
      <div>
        <label htmlFor="barber-name" className="font-semibold">
          {t('admin.barbers.name')}
        </label>
        <input id="barber-name" required maxLength={60} value={values.name} onChange={set('name')} className={inputClass} />
      </div>
      <div>
        <label htmlFor="barber-image" className="font-semibold">
          {t('admin.barbers.image')}
        </label>
        <input id="barber-image" type="url" maxLength={500} value={values.image_url} onChange={set('image_url')} aria-invalid={errors.image_url ? true : undefined} className={inputClass} />
        {errors.image_url && <p className="mt-1 text-sm text-neon-hover">{errors.image_url}</p>}
      </div>
      <div>
        <label htmlFor="barber-order" className="font-semibold">
          {t('admin.common.sortOrder')}
        </label>
        <input id="barber-order" inputMode="numeric" value={values.sort_order} onChange={set('sort_order')} aria-invalid={errors.sort_order ? true : undefined} className={`${inputClass} max-w-32`} />
        {errors.sort_order && <p className="mt-1 text-sm text-neon-hover">{errors.sort_order}</p>}
      </div>
      {!creating && (
        <div>
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={values.active}
              disabled={own}
              onChange={(event) => setValues((v) => ({ ...v, active: event.target.checked }))}
              aria-describedby={own ? 'barber-own-hint' : undefined}
              className="size-5 accent-wall"
            />
            {t('admin.common.active')}
          </label>
          {own && (
            <p id="barber-own-hint" className="text-sm text-vein">
              {t('admin.barbers.ownBarber')}
            </p>
          )}
        </div>
      )}
      <Notice tone="error">{failure && t(failure)}</Notice>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy ? t('common.saving') : t('admin.barbers.save')}
        </button>
        <button type="button" onClick={onCancel} className={secondaryButton}>
          {t('admin.common.cancel')}
        </button>
      </div>
    </form>
  )
}
