import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation } from 'react-router'

import { usePageMeta } from '../lib/usePageMeta.js'
import ConsentBanner from './ConsentBanner.jsx'
import SiteFooter from './SiteFooter.jsx'
import SiteHeader from './SiteHeader.jsx'

export default function Layout() {
  const { t } = useTranslation()
  const { pathname } = useLocation()

  usePageMeta(pathname)

  // A new page starts at the top, like a real page load would. Not the first one: the
  // visitor may have started scrolling its HTML before the scripts arrived.
  const shown = useRef(pathname)
  useLayoutEffect(() => {
    if (shown.current === pathname) return
    shown.current = pathname
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="flex min-h-svh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-alert focus:px-4 focus:py-2 focus:text-bone focus:outline-2 focus:outline-bone"
      >
        {t('nav.skipToContent')}
      </a>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
        <Outlet />
      </main>
      <SiteFooter />
      <ConsentBanner />
    </div>
  )
}
