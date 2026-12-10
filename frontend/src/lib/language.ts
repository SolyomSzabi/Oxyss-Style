import type { Lang } from '../api/types.ts'
import { isDemoPath } from './demoMode.ts'

/*
  The address decides the language of the public site: /services is Romanian,
  /hu/services Hungarian, /en/services English. vercel.json sends first-time visitors to
  the version their browser asks for, and those who picked a language to that one; the
  `lang` cookie holds their pick. The staff panel and the demo have one address each, so
  there the cookie or the browser decides directly.
*/
export const LANGUAGES: readonly Lang[] = ['ro', 'hu', 'en']
const DEFAULT: Lang = 'ro'

const isLang = (value: string | undefined): value is Lang => LANGUAGES.includes(value as Lang)

/** '/hu' and '/en'; nothing for Romanian. Also the router's basename. */
export function languagePrefix(lang: Lang) {
  return lang === DEFAULT ? '' : `/${lang}`
}

/** A public page's address in a language: ('hu', '/') -> '/hu'. */
export function localizedPath(lang: Lang, path: string) {
  return `${languagePrefix(lang)}${path === '/' ? '' : path}` || '/'
}

export function languageOfPath(pathname: string): Lang {
  const first = pathname.split('/')[1]
  return first !== DEFAULT && isLang(first) ? first : DEFAULT
}

export function rememberLanguage(lang: Lang) {
  document.cookie = `lang=${lang}; path=/; max-age=31536000; samesite=lax; secure`
}

export function initialLanguage({
  pathname,
  cookie = '',
  browser = '',
}: {
  pathname: string
  cookie?: string
  browser?: string
}): Lang {
  if (!/^\/staff(\/|$)/.test(pathname) && !isDemoPath(pathname)) return languageOfPath(pathname)
  const picked = cookie.match(/(?:^|;\s*)lang=(\w+)/)?.[1]
  return [picked, browser.slice(0, 2).toLowerCase()].find(isLang) ?? DEFAULT
}
