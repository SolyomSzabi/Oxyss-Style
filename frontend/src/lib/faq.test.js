import { expect, test } from 'vitest'

import i18n from '../i18n.js'
import { faqItems } from './faq.js'

const service = (id, category, offers) => ({ id, category, offers })
const barbers = [
  { id: 'oxy', name: 'Oxy' },
  { id: 'peter', name: 'Péter' },
]
const at = (price) => ({ price, minutes: 30 })
const answers = (priceList) =>
  Object.fromEntries(faqItems(i18n.getFixedT('en'), 'en', priceList).map((i) => [i.id, i.answer]))

test('prices and names follow the price list', () => {
  const services = [
    service('men-s-haircut', 'men', { oxy: at(70), peter: at(55) }),
    service('w', 'women', { oxy: at(105) }),
    service('c', 'children', { oxy: at(65) }),
  ]
  const now = answers({ barbers, services })
  expect(now.price).toMatch(/Oxy: RON.70, Péter: RON.55/)
  expect(now.who).toContain('Oxy')
  expect(now.who).not.toContain('Péter')

  services[2].offers.peter = at(60)
  expect(answers({ barbers, services }).who).toContain('Oxy, Péter')
})

test('without the price list only the fixed answers are left', () => {
  const ids = Object.keys(answers(null))
  expect(ids).not.toContain('price')
  expect(ids).not.toContain('who')
  expect(ids).toContain('pay')
})

test('every question has an answer in every language', () => {
  for (const lang of ['ro', 'hu', 'en']) {
    for (const { question, answer } of faqItems(i18n.getFixedT(lang), lang, null)) {
      expect(question + answer).not.toMatch(/faq\.|\{\{/)
    }
  }
})
