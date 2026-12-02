import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'

const TABS = [
  { to: '/staff/admin/barbers', key: 'admin.tabs.barbers' },
  { to: '/staff/admin/services', key: 'admin.tabs.services' },
]

/** Switches between the admin pages. */
export default function AdminTabs() {
  const { t } = useTranslation('staff')
  const { pathname } = useLocation()
  return (
    <nav aria-label={t('admin.nav')} className="flex gap-2">
      {TABS.map((tab) => {
        const active = pathname.startsWith(tab.to)
        return (
          <Link
            key={tab.to}
            to={tab.to}
            aria-current={active ? 'page' : undefined}
            className={`inline-flex min-h-11 items-center border px-5 font-medium ${
              active ? 'border-wall bg-wall text-bone' : 'border-wall/40 bg-white hover:border-wall'
            }`}
          >
            {t(tab.key)}
          </Link>
        )
      })}
    </nav>
  )
}
