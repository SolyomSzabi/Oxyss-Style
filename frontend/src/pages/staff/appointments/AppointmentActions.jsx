import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import ConfirmButton from '../../../components/staff/ConfirmButton.jsx'
import Notice from '../../../components/staff/Notice.jsx'
import { primaryButton, secondaryButton } from '../../../components/staff/styles.js'
import { allowedActions, shorterDurations } from '../../../lib/appointmentRules.js'
import { shopNowTime, shopToday } from '../../../lib/dates.ts'
import { useAuth } from '../../../lib/staffAuth.tsx'
import { errorKey } from '../../../lib/staffErrors.js'
import NoShowNotice from './NoShowNotice.tsx'

/**
 * Status buttons and "shorten" for one appointment, under a warning when the customer has
 * missed one before. Nothing happens optimistically:
 * the buttons are disabled while the request runs and the PATCH answer replaces the item.
 * `onChanged(updated)` gets the new appointment; `onStale()` asks the list to reload.
 */
export default function AppointmentActions({ appointment, onChanged, onStale }) {
  const { t } = useTranslation('staff')
  const { account, request } = useAuth()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const [duration, setDuration] = useState('')

  const actions = allowedActions(appointment, account, { date: shopToday(), time: shopNowTime() })
  const warning = <NoShowNotice appointment={appointment} onBlocked={onStale} />
  if (actions.length === 0) return warning

  async function send(body) {
    setBusy(true)
    setFailure(null)
    try {
      const updated = await request(`/staff/appointments/${encodeURIComponent(appointment.id)}`, {
        method: 'PATCH',
        body,
      })
      setDuration('')
      onChanged(updated)
    } catch (error) {
      setFailure(errorKey(error))
      // Somebody else changed or removed it: show what is really there.
      if (error.status === 409 || error.status === 404) onStale()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div role="group" aria-label={t('appointments.actions.label', { time: appointment.time })} className="mt-3 space-y-3">
      {warning}
      <div className="flex flex-wrap gap-2">
        {actions.includes('confirm') && (
          <button type="button" disabled={busy} className={primaryButton} onClick={() => send({ status: 'confirmed' })}>
            {t('appointments.actions.confirm')}
          </button>
        )}
        {actions.includes('complete') && (
          <button type="button" disabled={busy} className={primaryButton} onClick={() => send({ status: 'completed' })}>
            {t('appointments.actions.complete')}
          </button>
        )}
        {actions.includes('no_show') && (
          <ConfirmButton disabled={busy} className={secondaryButton} onConfirm={() => send({ status: 'no_show' })}>
            {t('appointments.actions.no_show')}
          </ConfirmButton>
        )}
        {actions.includes('came') && (
          <ConfirmButton disabled={busy} className={secondaryButton} onConfirm={() => send({ status: 'completed' })}>
            {t('appointments.actions.came')}
          </ConfirmButton>
        )}
        {actions.includes('cancel') && (
          <ConfirmButton disabled={busy} className={secondaryButton} onConfirm={() => send({ status: 'cancelled' })}>
            {t('appointments.actions.cancel')}
          </ConfirmButton>
        )}
      </div>

      {actions.includes('shorten') && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex max-w-full flex-wrap items-center gap-2">
            <span className="text-sm font-medium">{t('appointments.actions.shortenTo')}</span>
            <select
              value={duration}
              disabled={busy}
              onChange={(event) => setDuration(event.target.value)}
              className="min-h-11 max-w-full min-w-0 border border-muted/40 bg-bone px-2"
            >
              <option value="">{t('appointments.actions.shortenPick')}</option>
              {shorterDurations(appointment).map((minutes) => (
                <option key={minutes} value={minutes}>
                  {t('appointments.card.minutes', { count: minutes })}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={busy || duration === ''}
            className={secondaryButton}
            onClick={() => send({ duration_minutes: Number(duration) })}
          >
            {t('appointments.actions.shortenApply')}
          </button>
        </div>
      )}

      <Notice tone="error">{failure && t(failure)}</Notice>
    </div>
  )
}
