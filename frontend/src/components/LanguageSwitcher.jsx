import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { IS_DEMO } from '../lib/demoMode.ts'
import { localizedPath, rememberLanguage } from '../lib/language.ts'

const LANGUAGES = [
  { code: 'ro', label: 'RO', name: 'Română' },
  { code: 'hu', label: 'HU', name: 'Magyar' },
  { code: 'en', label: 'EN', name: 'English' },
]

/** Links to the same page in the other languages; the staff panel and the demo switch in place. */
export default function LanguageSwitcher({ className = '' }) {
  const { t, i18n } = useTranslation()
  const { pathname, search } = useLocation()
  const current = i18n.resolvedLanguage
  const inPlace = IS_DEMO || pathname.startsWith('/staff')

  useEffect(() => {
    document.documentElement.lang = current
  }, [current])

  return (
    <div role="group" aria-label={t('nav.language')} className={`flex text-sm ${className}`}>
      {LANGUAGES.map(({ code, label, name }) => {
        const active = code === current
        const common = {
          lang: code,
          'aria-label': name,
          className: `inline-flex min-h-11 min-w-11 items-center justify-center px-2 font-medium transition-opacity ${
            active ? '' : 'opacity-75 hover:opacity-100'
          }`,
        }
        const text = <span className={active ? 'border-b-2 border-oak pb-0.5' : ''}>{label}</span>

        if (inPlace) {
          return (
            <button
              key={code}
              type="button"
              aria-pressed={active}
              onClick={() => {
                rememberLanguage(code)
                i18n.changeLanguage(code)
              }}
              {...common}
            >
              {text}
            </button>
          )
        }
        return (
          <a
            key={code}
            // Only the booking page keeps anything in the query: the choices made so far.
            href={localizedPath(code, pathname) + (pathname === '/booking' ? search : '')}
            hrefLang={code}
            aria-current={active ? 'true' : undefined}
            onClick={() => rememberLanguage(code)}
            {...common}
          >
            {text}
          </a>
        )
      })}
    </div>
  )
}
