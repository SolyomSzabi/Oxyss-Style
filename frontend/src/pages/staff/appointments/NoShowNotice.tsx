import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { Appointment, BlockedContactCreate } from '../../../api/types.ts'
import ConfirmButton from '../../../components/staff/ConfirmButton.jsx'
import Notice from '../../../components/staff/Notice.jsx'
import { secondaryButton } from '../../../components/staff/styles.js'
import { ApiError } from '../../../lib/api.ts'
import { useAuth } from '../../../lib/staffAuth.tsx'
import { errorKey } from '../../../lib/staffErrors.js'

/**
 * Says how often the customer of this booking did not come, from the first time on. Admins
 * can block them right here: the phone number and the email address go on the list together.
 * A block is shown even without a no-show, as it stays when a mistaken one is taken back.
 */
export default function NoShowNotice({ appointment: a, onBlocked }: { appointment: Appointment; onBlocked: () => void }) {
  const { t } = useTranslation('staff')
  const { account, request } = useAuth()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  if (!a.no_shows && !a.blocked) return null

  async function block() {
    setBusy(true)
    setFailure(null)
    const note = t('appointments.noShows.note', { count: a.no_shows })
    const contacts: BlockedContactCreate[] = []
    if (a.customer_phone) contacts.push({ kind: 'phone', value: a.customer_phone, note })
    if (a.customer_email) contacts.push({ kind: 'email', value: a.customer_email, note })
    try {
      for (const body of contacts) {
        try {
          await request('/staff/blocked-contacts', { method: 'POST', body })
        } catch (error) {
          // Already on the list is what we want.
          if (!(error instanceof ApiError && error.status === 409)) throw error
        }
      }
      onBlocked()
    } catch (error) {
      setFailure(t(errorKey(error)))
      setBusy(false)
    }
  }

  return (
    <div className="mt-3 space-y-2 border-l-4 border-alert bg-alert/10 px-4 py-3 text-[0.95rem]">
      {a.no_shows > 0 && (
        <p role="status" className="font-semibold">
          {t('appointments.noShows.count', { count: a.no_shows })}
        </p>
      )}
      {a.blocked && <p>{t('appointments.noShows.blocked')}</p>}
      {!a.blocked && account?.is_admin && (
        <>
          <p className="text-sm">{t('appointments.noShows.hint')}</p>
          <ConfirmButton disabled={busy} className={secondaryButton} onConfirm={block}>
            {t('appointments.noShows.block')}
          </ConfirmButton>
        </>
      )}
      <Notice tone="error">{failure}</Notice>
    </div>
  )
}
