import { useTranslation } from 'react-i18next'

import { errorKey } from '../../lib/staffErrors.js'
import Notice from './Notice.jsx'

/** A failed load, with a Retry button. */
export default function ErrorState({ error, onRetry, className = '' }) {
  const { t } = useTranslation('staff')
  return (
    <div className={`space-y-3 ${className}`}>
      <Notice tone="error">{t(errorKey(error))}</Notice>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-11 items-center border border-wall px-4 font-medium transition-colors hover:bg-wall hover:text-bone"
        >
          {t('common.retry')}
        </button>
      )}
    </div>
  )
}
