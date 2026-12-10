import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

const LANGUAGES = [
  { code: 'ro', label: 'RO', name: 'Română' },
  { code: 'hu', label: 'HU', name: 'Magyar' },
  { code: 'en', label: 'EN', name: 'English' },
]

export default function LanguageSwitcher({ className = '' }) {
  const { t, i18n } = useTranslation()
  const current = i18n.resolvedLanguage

  useEffect(() => {
    document.documentElement.lang = current
  }, [current])

  return (
    <div role="group" aria-label={t('nav.language')} className={`flex text-sm ${className}`}>
      {LANGUAGES.map(({ code, label, name }) => {
        const active = code === current
        return (
          <button
            key={code}
            type="button"
            lang={code}
            aria-label={name}
            aria-pressed={active}
            onClick={() => i18n.changeLanguage(code)}
            className={`min-h-11 min-w-11 px-2 font-medium transition-opacity ${
              active ? '' : 'opacity-75 hover:opacity-100'
            }`}
          >
            <span className={active ? 'border-b-2 border-oak pb-0.5' : ''}>{label}</span>
          </button>
        )
      })}
    </div>
  )
}
