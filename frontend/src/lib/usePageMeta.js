import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { pageMeta } from './pageMeta.js'

/**
 * Keeps the tab title, description and canonical address right while moving between pages.
 * The first page arrives with them in its HTML (scripts/prerender.js).
 */
export function usePageMeta(pathname) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage

  useEffect(() => {
    const { title, description, canonical } = pageMeta(pathname, lang, t)
    document.title = title
    document.querySelector('meta[name="description"]')?.setAttribute('content', description)
    if (canonical) document.querySelector('link[rel="canonical"]')?.setAttribute('href', canonical)
  }, [pathname, t, lang])
}
