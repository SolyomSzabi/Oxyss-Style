import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Outlet, useLocation } from 'react-router'

import { useAuth } from '../../lib/staffAuth.jsx'
import LanguageSwitcher from '../LanguageSwitcher.jsx'
import Logo from '../Logo.jsx'
import StaffNav from './StaffNav.jsx'

/** The staff panel shell: slim top bar, tab bar on phones, no public footer or banners. */
export default function StaffLayout() {
  const { t } = useTranslation('staff')
  const { account, logout } = useAuth()
  const { pathname } = useLocation()
  const [signingOut, setSigningOut] = useState(false)
  const mainRef = useRef(null)

  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    mainRef.current?.scrollTo(0, 0)
  }, [pathname])

  async function signOut() {
    setSigningOut(true)
    await logout()
  }

  return (
    <div className="flex h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-neon focus:px-4 focus:py-2 focus:text-white"
      >
        {t('layout.skip')}
      </a>
      <header className="z-40 shrink-0 border-b border-wall-line bg-wall text-bone">
        <div className="site-container flex min-h-14 items-center gap-3 md:gap-6">
          <Link to="/staff/appointments" className="flex items-center text-bone" aria-label="Oxyss">
            <Logo className="h-9" label={null} />
          </Link>
          <StaffNav variant="top" />
          <div className="ml-auto flex items-center gap-1 md:gap-3">
            {account && <span className="hidden max-w-40 truncate text-sm text-bone-dim sm:inline">{account.barber_name ?? account.username}</span>}
            <LanguageSwitcher />
            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              className="min-h-11 max-w-[7.5rem] px-2 text-left text-xs leading-tight text-bone-dim hover:text-bone disabled:opacity-60 md:max-w-none md:text-sm"
            >
              {t('account.signOut')}
            </button>
          </div>
        </div>
      </header>
      {/* Only this area scrolls, so a page can fill the screen (the day timeline does). */}
      <main
        id="main"
        ref={mainRef}
        tabIndex={-1}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto focus:outline-none"
      >
        {/* min-h-0 lets the day timeline fit the screen; longer pages overflow and <main>
            scrolls. The room for the phone tab bar is a real element, not bottom padding:
            padding stays at the container's edge, so overflowing content would end under
            the tab bar. */}
        <div className="site-container flex min-h-0 flex-1 flex-col pt-3 md:pt-6">
          <Outlet />
          <div aria-hidden="true" className="h-[calc(4.5rem+env(safe-area-inset-bottom))] shrink-0 md:h-10" />
        </div>
      </main>
      <StaffNav variant="bar" />
    </div>
  )
}
