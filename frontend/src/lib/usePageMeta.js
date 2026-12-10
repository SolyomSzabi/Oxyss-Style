import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { SHOP } from './shop.js'

const PAGES = { '/services': 'services', '/gallery': 'gallery', '/contact': 'contact', '/booking': 'booking' }
const LEGAL = { '/privacy': 'privacy', '/cookies': 'cookies', '/terms': 'terms' }

function canonicalTag() {
  const existing = document.querySelector('link[rel="canonical"]')
  if (existing) return existing
  const link = document.createElement('link')
  link.rel = 'canonical'
  return document.head.appendChild(link)
}

/**
 * Tab title, description and canonical address of the current page, in the visitor's
 * language (index.html holds the Romanian home page ones for crawlers and the first paint).
 */
export function usePageMeta(pathname) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage

  useEffect(() => {
    const path = pathname.replace(/\/+$/, '') || '/'
    const page = PAGES[path]
    const legal = LEGAL[path]

    if (page) document.title = t(`meta.pages.${page}.title`)
    else if (legal) document.title = `${t(`footer.legal.${legal}`)} – Oxyss`
    else document.title = t('meta.title')

    document
      .querySelector('meta[name="description"]')
      ?.setAttribute('content', t(page ? `meta.pages.${page}.description` : 'meta.description'))

    // ?lng=hu is the Hungarian address of a page (see public/sitemap.xml); every other
    // parameter, such as the choices on the booking page, is not a page of its own.
    const linked = new URLSearchParams(window.location.search).get('lng')
    canonicalTag().href = `${SHOP.siteUrl}${path}${linked === lang ? `?lng=${lang}` : ''}`
  }, [pathname, t, lang])
}
