import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

import { LANGUAGES, initialLanguage } from './lib/language.js'
import en from './locales/en/translation.json'
import hu from './locales/hu/translation.json'
import ro from './locales/ro/translation.json'

i18n.use(initReactI18next).init({
  resources: {
    ro: { translation: ro },
    hu: { translation: hu },
    en: { translation: en },
  },
  // While prerendering there is no window; entry-server.jsx sets each page's language.
  lng:
    typeof window === 'undefined'
      ? 'ro'
      : initialLanguage({
          pathname: window.location.pathname,
          cookie: document.cookie,
          browser: navigator.language,
        }),
  fallbackLng: 'ro',
  supportedLngs: LANGUAGES,
  interpolation: { escapeValue: false },
})

export default i18n
