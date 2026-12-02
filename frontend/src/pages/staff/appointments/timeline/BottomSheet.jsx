import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { secondaryButton } from '../../../../components/staff/styles.js'

/**
 * A bottom sheet on phones (a native modal <dialog>: focus trap, Esc and the backdrop come
 * for free), centred from md up. Mount it to open it; `onClose` is called when it closes.
 * `label` names the dialog for screen readers.
 */
export default function BottomSheet({ label, onClose, children }) {
  const { t } = useTranslation('staff')
  const ref = useRef(null)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(event) => event.target === ref.current && ref.current.close()}
      className="m-0 mt-auto max-h-[90dvh] w-full max-w-none overflow-y-auto border-t-2 border-wall bg-marble p-3 text-wall backdrop:bg-wall/60 md:m-auto md:max-w-xl md:border-2"
    >
      {children}
      <div className="mt-3 pb-[env(safe-area-inset-bottom)]">
        <button type="button" className={`${secondaryButton} w-full`} onClick={() => ref.current.close()}>
          {t('appointments.timeline.close')}
        </button>
      </div>
    </dialog>
  )
}
