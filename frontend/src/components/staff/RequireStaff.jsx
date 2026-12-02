import { useTranslation } from 'react-i18next'
import { Navigate, useLocation } from 'react-router'

import { useAuth } from '../../lib/staffAuth.jsx'

/** Staff pages need a signed-in account; others go to the login page and come back. */
export default function RequireStaff({ children }) {
  const { t } = useTranslation('staff')
  const { status, endReason } = useAuth()
  const location = useLocation()

  if (status === 'checking') {
    return (
      <p role="status" className="px-5 py-16 text-center text-wall/70">
        {t('common.checkingSession')}
      </p>
    )
  }
  if (status === 'out') {
    // Same state as expire() sets, so it does not matter which redirect lands last.
    const from = `${location.pathname}${location.search}`
    return <Navigate to="/staff/login" replace state={{ from, reason: endReason ?? undefined }} />
  }
  return children
}
