import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, useLocation } from 'react-router'

import { NAV_LINKS } from '../lib/shop.js'
import LanguageSwitcher from './LanguageSwitcher.jsx'
import Logo from './Logo.jsx'

function navClass({ isActive }) {
  return [
    'relative py-2 font-medium transition-colors after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:bg-oak after:transition-transform after:duration-300',
    isActive
      ? 'text-ink'
      : 'text-muted after:scale-x-0 hover:text-ink hover:after:scale-x-100',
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
    <header className="sticky top-0 z-40 border-b border-paper-line bg-paper text-ink">
      <div className="site-container flex h-16 items-center gap-3 sm:gap-6 lg:h-20">
        <Link to="/" onClick={toTopIfCurrent('/')} className="flex items-center" aria-label={t('nav.homeLabel')}>
          <Logo className="h-11" label={null} />
        </Link>

        <nav aria-label={t('nav.main')} className="hidden lg:block">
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
          <LanguageSwitcher className="hidden lg:flex" />
          {!onBooking && (
            <Link
              to="/booking"
              className="btn-primary min-h-11 px-4 text-sm sm:px-5 sm:text-base lg:ml-3"
            >
              {t('nav.bookAppointment')}
            </Link>
          )}
          <button
            type="button"
            className="inline-flex min-h-11 min-w-11 items-center justify-center lg:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            onClick={() => setOpenOn(menuOpen ? null : pathname)}
          >
            <span className="sr-only">{menuOpen ? t('nav.closeMenu') : t('nav.openMenu')}</span>
            <MenuIcon open={menuOpen} />
          </button>
        </div>
      </div>

      <div id="mobile-menu" hidden={!menuOpen} className="border-t border-paper-line pb-1 lg:hidden">
        <nav aria-label={t('nav.main')} className="site-container pb-4">
          <ul className="flex flex-col text-lg">
            {NAV_LINKS.map((link) => (
              <li key={link.to}>
                <NavLink to={link.to} end onClick={toTopIfCurrent(link.to)} className={({ isActive }) =>
                  `flex min-h-12 items-center ${isActive ? 'font-semibold text-ink' : 'text-ink-2'}`
                }>
                  {t(link.key)}
                </NavLink>
              </li>
            ))}
          </ul>
          <LanguageSwitcher className="mt-2 -ml-2" />
          {/* Quiet, but one tap away for the barbers on their phones. */}
          <a
            href="/staff"
            rel="nofollow"
            className="mt-3 flex min-h-11 items-center border-t border-paper-line pt-3 text-sm text-muted hover:text-ink"
          >
            {t('footer.bottom.staffLogin')}
          </a>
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
