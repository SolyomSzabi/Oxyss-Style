import { LANGUAGES, localizedPath } from './language.js'
import { SHOP } from './shop.js'

/** The public pages search engines should know, each in three languages. */
export const PAGES = { '/': 'home', '/services': 'services', '/gallery': 'gallery', '/contact': 'contact', '/booking': 'booking' }
/** Their text is Romanian in every language, so the Romanian address is the canonical one. */
export const LEGAL_PAGES = { '/privacy': 'privacy', '/cookies': 'cookies', '/terms': 'terms' }

export const pageUrl = (lang, path) => SHOP.siteUrl + localizedPath(lang, path)

/** Title, description and addresses of a public page; `path` without the language prefix. */
export function pageMeta(path, lang, t) {
  const page = PAGES[path]
  const legal = LEGAL_PAGES[path]

  if (legal) {
    return {
      title: `${t(`footer.legal.${legal}`)} – Oxyss`,
      description: t('meta.description'),
      canonical: pageUrl('ro', path),
      alternates: [],
    }
  }
  if (!page) return { title: `${t('notFound.title')} – Oxyss`, description: '', canonical: null, alternates: [] }

  const own = page !== 'home'
  return {
    title: t(own ? `meta.pages.${page}.title` : 'meta.title'),
    description: t(own ? `meta.pages.${page}.description` : 'meta.description'),
    canonical: pageUrl(lang, path),
    alternates: [
      ...LANGUAGES.map((code) => ({ lang: code, href: pageUrl(code, path) })),
      { lang: 'x-default', href: pageUrl('ro', path) },
    ],
  }
}
