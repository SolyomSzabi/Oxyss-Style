import { useTranslation } from 'react-i18next'

import { useAuth } from '../../lib/staffAuth.jsx'

/** Admin pages show an inline "admin only" panel to everyone else. */
export default function RequireAdmin({ children }) {
  const { t } = useTranslation('staff')
  const { isAdmin } = useAuth()
  if (isAdmin) return children
  return (
    <div role="alert" className="border-l-4 border-vein bg-marble-shade px-5 py-6">
      <h1 className="text-2xl font-bold">{t('admin.only.title')}</h1>
      <p className="mt-2">{t('admin.only.text')}</p>
    </div>
  )
}
