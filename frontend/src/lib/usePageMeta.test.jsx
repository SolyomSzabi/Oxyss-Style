import { render } from '@testing-library/react'
import { beforeEach, expect, test } from 'vitest'

import i18n from '../i18n.js'
import { usePageMeta } from './usePageMeta.js'

function Page({ path }) {
  usePageMeta(path)
  return null
}

const canonical = () => document.querySelector('link[rel="canonical"]').href

beforeEach(async () => {
  window.history.replaceState(null, '', '/')
  await i18n.changeLanguage('hu')
})

test('every page has its own title and canonical address', () => {
  const { rerender } = render(<Page path="/services" />)
  expect(document.title).toMatch(/^Szolgáltatások és árak/)
  expect(canonical()).toMatch(/\/services$/)

  rerender(<Page path="/" />)
  expect(document.title).toBe(i18n.t('meta.title'))
  expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(1)
})

test('the canonical address keeps the language link but not booking choices', () => {
  window.history.replaceState(null, '', '/booking?barber=x&lng=hu')
  render(<Page path="/booking" />)
  expect(canonical()).toMatch(/\/booking\?lng=hu$/)
})
