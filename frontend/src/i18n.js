import i18n from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'

import en from './locales/en/translation.json'
import hu from './locales/hu/translation.json'
import ro from './locales/ro/translation.json'

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      ro: { translation: ro },
      hu: { translation: hu },
      en: { translation: en },
    },
    fallbackLng: 'ro',
    supportedLngs: ['ro', 'hu', 'en'],
    interpolation: { escapeValue: false },
  })

export default i18n
