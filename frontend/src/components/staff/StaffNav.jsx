import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'

import { useAuth } from '../../lib/staffAuth.jsx'

const ITEMS = [
  { to: '/staff/appointments', key: 'nav.appointments', exact: true },
  { to: '/staff/appointments/new', key: 'nav.new' },
  { to: '/staff/schedule', key: 'nav.schedule' },
  { to: '/staff/offers', key: 'nav.offers' },
  { to: '/staff/admin/barbers', key: 'nav.admin', prefix: '/staff/admin', adminOnly: true },
]

function isActive(item, pathname) {
  if (item.prefix) return pathname.startsWith(item.prefix)
  return item.exact ? pathname === item.to : pathname.startsWith(item.to)
}

/** Top navigation from md up (variant "top"), a fixed tab bar on phones (variant "bar"). */
export default function StaffNav({ variant }) {
  const { t } = useTranslation('staff')
  const { isAdmin } = useAuth()
  const { pathname } = useLocation()
  const items = ITEMS.filter((item) => isAdmin || !item.adminOnly)
  const bar = variant === 'bar'

  return (
    <nav
      aria-label={t('layout.nav')}
      className={
        bar
          ? 'fixed inset-x-0 bottom-0 z-30 border-t border-wall-line bg-wall pb-[env(safe-area-inset-bottom)] md:hidden'
          : 'hidden md:block'
      }
    >
      <ul
        className={bar ? 'grid' : 'flex gap-6'}
        style={bar ? { gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` } : undefined}
      >
        {items.map((item) => {
          const active = isActive(item, pathname)
          const style = bar
            ? `flex min-h-14 items-center justify-center px-1 text-center text-sm leading-tight ${
                active ? 'bg-wall-deep text-bone shadow-[inset_0_3px_0_var(--color-neon)]' : 'text-bone-dim'
              }`
            : `relative flex min-h-11 items-center ${
                active
                  ? 'text-bone after:absolute after:inset-x-0 after:bottom-1 after:h-0.5 after:-skew-x-[24deg] after:bg-neon'
                  : 'text-bone-dim hover:text-bone'
              }`
          return (
            <li key={item.to}>
              <Link to={item.to} aria-current={active ? 'page' : undefined} className={style}>
                {t(item.key)}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
