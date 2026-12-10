import { expect, test } from 'vitest'

import { initialLanguage, languageOfPath, localizedPath } from './language.js'

test('the address holds the language', () => {
  expect(localizedPath('ro', '/')).toBe('/')
  expect(localizedPath('hu', '/')).toBe('/hu')
  expect(localizedPath('en', '/services')).toBe('/en/services')
  expect(languageOfPath('/hu')).toBe('hu')
  expect(languageOfPath('/en/booking')).toBe('en')
  expect(languageOfPath('/services')).toBe('ro')
  expect(languageOfPath('/hungary')).toBe('ro')
})

test('a public page ignores the browser language, the staff panel follows the pick, then the browser', () => {
  expect(initialLanguage({ pathname: '/services', cookie: 'lang=hu', browser: 'en-US' })).toBe('ro')
  expect(initialLanguage({ pathname: '/staff/login', cookie: 'a=1; lang=hu', browser: 'en-US' })).toBe('hu')
  expect(initialLanguage({ pathname: '/staff', browser: 'en-US' })).toBe('en')
  expect(initialLanguage({ pathname: '/staff', cookie: 'lang=xx', browser: 'de-DE' })).toBe('ro')
})
