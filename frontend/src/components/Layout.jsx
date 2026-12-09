import { useEffect, useLayoutEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation } from 'react-router'

import ConsentBanner from './ConsentBanner.jsx'
import SiteFooter from './SiteFooter.jsx'
import SiteHeader from './SiteHeader.jsx'

export default function Layout() {
  const { t, i18n } = useTranslation()
  const { pathname } = useLocation()

  // Tab title and description in the visitor's language (index.html holds the Romanian
  // ones for crawlers and the first paint).
  useEffect(() => {
    document.title = t('meta.title')
    document.querySelector('meta[name="description"]')?.setAttribute('content', t('meta.description'))
  }, [t, i18n.resolvedLanguage])

  // A new page starts at the top, like a real page load would.
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="flex min-h-svh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-oxblood focus:px-4 focus:py-2 focus:text-bone focus:outline-2 focus:outline-bone"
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
