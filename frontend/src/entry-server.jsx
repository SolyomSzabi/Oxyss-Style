import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import { StaticRouter } from 'react-router'

import App from './App.jsx'
import i18n from './i18n.js'
import { api } from './lib/api.js'
import { ConsentProvider } from './lib/consent.jsx'
import { LANGUAGES, languagePrefix, localizedPath } from './lib/language.js'
import { LEGAL_PAGES, PAGES, pageMeta, pageUrl } from './lib/pageMeta.js'
import { photo } from './lib/photos.js'
import { setPrefetched } from './lib/prefetched.js'
import { SHOP } from './lib/shop.js'
import { businessData, faqData } from './lib/structuredData.js'
import { priceListPaths, prefetchedPriceList } from './lib/usePriceList.js'

/* Build-time only: scripts/prerender.js turns this into the HTML files. */

export { LANGUAGES, PAGES, localizedPath, pageUrl }
export const ROUTES = [...Object.keys(PAGES), ...Object.keys(LEGAL_PAGES)]

/** The public API answers the pages are built from, by path. */
export async function loadAnswers() {
  const [services, barbers] = await Promise.all([api('/services'), api('/barbers')])
  const paths = priceListPaths(barbers)
  const lists = await Promise.all(paths.map((path) => api(path)))
  return { '/services': services, '/barbers': barbers, ...Object.fromEntries(paths.map((path, i) => [path, lists[i]])) }
}

/** One page in one language: what goes into <head>, the markup, and the answers it used. */
export async function renderPage(path, lang, answers) {
  await i18n.changeLanguage(lang)
  const used = {}
  setPrefetched(
    new Proxy(answers, {
      get(target, key) {
        if (key in target) used[key] = target[key]
        return target[key]
      },
    }),
  )
  const html = renderToString(
    <StrictMode>
      <StaticRouter basename={languagePrefix(lang) || '/'} location={localizedPath(lang, path)}>
        <ConsentProvider>
          <App />
        </ConsentProvider>
      </StaticRouter>
    </StrictMode>,
  )
  const usedHere = { ...used }
  const priceList = prefetchedPriceList()
  const structuredData = path in PAGES ? [businessData(path, lang, i18n.t, priceList)] : []
  if (path === '/services') structuredData.push(faqData(lang, i18n.t, priceList))

  return {
    html,
    answers: usedHere,
    meta: pageMeta(path, lang, i18n.t),
    structuredData,
    heroPhoto: path === '/' ? photo('shop-motorcycle') : null,
    shareImage: `${SHOP.siteUrl}/share.jpg`,
  }
}
