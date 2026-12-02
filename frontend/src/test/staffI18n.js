import i18n from '../i18n.js'
import en from '../locales/en/staff.json'
import hu from '../locales/hu/staff.json'
import ro from '../locales/ro/staff.json'

// Texts for staff tests, in English.
for (const [lng, bundle] of Object.entries({ ro, hu, en })) {
  i18n.addResourceBundle(lng, 'staff', bundle, true, true)
}
await i18n.changeLanguage('en')

export default i18n
