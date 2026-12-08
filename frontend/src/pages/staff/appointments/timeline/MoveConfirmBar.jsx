import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import Notice from '../../../../components/staff/Notice.jsx'
import { primaryButton, secondaryButton } from '../../../../components/staff/styles.js'

/**
 * "Move to 10:30, Demo Barber 1? Save / Cancel", fixed to the bottom of the screen (above the
 * phone tab bar and the safe area). Focus starts on Save; Escape cancels. Nothing is saved
 * before Save. `error` is a translation key of a failed attempt (the bar stays for a retry).
 */
export default function MoveConfirmBar({ time, barber, saving, error, onSave, onCancel }) {
  const { t } = useTranslation('staff')
  const saveRef = useRef(null)

  useEffect(() => {
    saveRef.current?.focus()
  }, [])

  return (
    <div
      role="group"
      aria-label={t('appointments.move.barLabel')}
      aria-busy={saving}
      onKeyDown={(event) => event.key === 'Escape' && !saving && onCancel()}
      className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-40 border-t-2 border-oxblood bg-ink p-3 text-bone shadow-[0_-4px_16px_rgb(0_0_0/0.3)] md:bottom-0 md:pb-3"
    >
      <div className="site-container space-y-2">
        <p className="font-semibold">{t('appointments.move.confirm', { time, barber })}</p>
        {error && <Notice tone="error">{t(error)}</Notice>}
        <div className="flex gap-2">
          <button ref={saveRef} type="button" disabled={saving} className={`${primaryButton} flex-1 md:flex-none`} onClick={onSave}>
            {saving ? t('common.saving') : t('appointments.move.save')}
          </button>
          <button
            type="button"
            disabled={saving}
            className={`${secondaryButton} flex-1 border-bone text-bone hover:bg-bone hover:text-ink md:flex-none`}
            onClick={onCancel}
          >
            {t('appointments.move.cancel')}
          </button>
        </div>
      </div>
    </div>
  )
}
