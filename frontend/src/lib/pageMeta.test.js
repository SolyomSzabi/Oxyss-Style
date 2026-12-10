import { expect, test } from 'vitest'

import i18n from '../i18n.js'
import { pageMeta } from './pageMeta.js'
import { SHOP } from './shop.ts'

const meta = (path, lang) => pageMeta(path, lang, i18n.getFixedT(lang))

test('every page has its own title and address in every language', () => {
  const services = meta('/services', 'hu')
  expect(services.title).toMatch(/^Szolgáltatások és árak/)
  expect(services.canonical).toBe(`${SHOP.siteUrl}/hu/services`)
  expect(services.alternates.map((a) => a.href)).toEqual(
    ['/services', '/hu/services', '/en/services', '/services'].map((path) => SHOP.siteUrl + path),
  )
  expect(meta('/', 'ro').canonical).toBe(`${SHOP.siteUrl}/`)
})

test('legal pages point at the Romanian original', () => {
  expect(meta('/privacy', 'en').canonical).toBe(`${SHOP.siteUrl}/privacy`)
})
