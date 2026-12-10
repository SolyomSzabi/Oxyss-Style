/*
  The address decides the language of the public site: /services is Romanian,
  /hu/services Hungarian, /en/services English. vercel.json sends first-time visitors to
  the version their browser asks for, and those who picked a language to that one; the
  `lang` cookie holds their pick. The staff panel has one address, so there the cookie or
  the browser decides directly.
*/
export const LANGUAGES = ['ro', 'hu', 'en']
const DEFAULT = 'ro'

/** '/hu' and '/en'; nothing for Romanian. Also the router's basename. */
export function languagePrefix(lang) {
  return lang === DEFAULT ? '' : `/${lang}`
}

/** A public page's address in a language: ('hu', '/') -> '/hu'. */
export function localizedPath(lang, path) {
  return `${languagePrefix(lang)}${path === '/' ? '' : path}` || '/'
}

export function languageOfPath(pathname) {
  const first = pathname.split('/')[1]
  return first !== DEFAULT && LANGUAGES.includes(first) ? first : DEFAULT
}

export function rememberLanguage(lang) {
  document.cookie = `lang=${lang}; path=/; max-age=31536000; samesite=lax; secure`
}

export function initialLanguage({ pathname, cookie = '', browser = '' }) {
  if (!/^\/staff(\/|$)/.test(pathname)) return languageOfPath(pathname)
  const picked = cookie.match(/(?:^|;\s*)lang=(\w+)/)?.[1]
  return [picked, browser.slice(0, 2).toLowerCase()].find((lang) => LANGUAGES.includes(lang)) ?? DEFAULT
}
