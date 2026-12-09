import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, useLocation } from 'react-router'

import { NAV_LINKS } from '../lib/shop.js'
import LanguageSwitcher from './LanguageSwitcher.jsx'
import Logo from './Logo.jsx'

function navClass({ isActive }) {
  return [
    'relative py-2 font-medium transition-colors',
    isActive
      ? 'text-bone after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:bg-mustard'
      : 'text-bone-dim hover:text-bone',
  ].join(' ')
}

export default function SiteHeader() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  // The menu is open for one page only: navigating elsewhere closes it.
  const [openOn, setOpenOn] = useState(null)
  const menuOpen = openOn === pathname
  // On the booking page itself the button would only take room from the logo and menu.
  const onBooking = pathname.startsWith('/booking')

  // A link to the page you are on changes nothing in the router, so the scroll-to-top in
  // Layout never runs. Do it here instead (the logo on the home page, for one).
  const toTopIfCurrent = (to) => () => {
    if (to !== pathname) return
    setOpenOn(null)
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
  }

  return (
    <header className="trim-b sticky top-0 z-40 bg-ink text-bone">
      <div className="site-container flex h-16 items-center gap-3 sm:gap-6">
        <Link to="/" onClick={toTopIfCurrent('/')} className="flex items-center text-bone" aria-label={t('nav.homeLabel')}>
          <Logo className="h-11" label={null} />
        </Link>

        <nav aria-label={t('nav.main')} className="hidden md:block">
          <ul className="flex gap-6 text-[0.95rem]">
            {NAV_LINKS.map((link) => (
              <li key={link.to}>
                <NavLink to={link.to} end onClick={toTopIfCurrent(link.to)} className={navClass}>
                  {t(link.key)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <LanguageSwitcher className="hidden md:flex" />
          {!onBooking && (
            <Link
              to="/booking"
              className="btn-primary btn-primary--on-ink min-h-11 px-2.5 text-[0.8rem] tracking-[0.06em] sm:px-4 sm:text-base sm:tracking-[0.1em] md:ml-3"
            >
              {t('nav.bookAppointment')}
            </Link>
          )}
          <button
            type="button"
            className="inline-flex min-h-11 min-w-11 items-center justify-center md:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            onClick={() => setOpenOn(menuOpen ? null : pathname)}
          >
            <span className="sr-only">{menuOpen ? t('nav.closeMenu') : t('nav.openMenu')}</span>
            <MenuIcon open={menuOpen} />
          </button>
        </div>
      </div>

      <div id="mobile-menu" hidden={!menuOpen} className="border-t border-ink-line pb-1 md:hidden">
        <nav aria-label={t('nav.main')} className="site-container pb-4">
          <ul className="flex flex-col text-lg">
            {NAV_LINKS.map((link) => (
              <li key={link.to}>
                <NavLink to={link.to} end onClick={toTopIfCurrent(link.to)} className={({ isActive }) =>
                  `flex min-h-12 items-center ${isActive ? 'text-bone' : 'text-bone-dim'}`
                }>
                  {t(link.key)}
                </NavLink>
              </li>
            ))}
          </ul>
          <LanguageSwitcher className="mt-2 -ml-2" />
          {/* Quiet, but one tap away for the barbers on their phones. */}
          <Link
            to="/staff"
            className="mt-3 flex min-h-11 items-center border-t border-ink-line pt-3 text-sm text-bone-dim hover:text-bone"
          >
            {t('footer.bottom.staffLogin')}
          </Link>
        </nav>
      </div>
    </header>
  )
}

function MenuIcon({ open }) {
  // Two bars at the ceiling-light angle; they cross when the menu is open.
  return (
    <svg width="26" height="20" viewBox="0 0 26 20" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        {open ? (
          <>
            <line x1="5" y1="3" x2="21" y2="17" />
            <line x1="5" y1="17" x2="21" y2="3" />
          </>
        ) : (
          <>
            <line x1="2" y1="8" x2="24" y2="2" />
            <line x1="2" y1="18" x2="24" y2="12" />
          </>
        )}
      </g>
    </svg>
  )
}
