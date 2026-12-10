import { expect, test } from 'vitest'

import i18n from '../i18n.js'
import { businessData } from './structuredData.js'

const priceList = {
  barbers: [
    { id: 'oxy', name: 'Oxy' },
    { id: 'peter', name: 'Péter' },
  ],
  services: [
    {
      id: 'cut',
      category: 'men',
      name: { ro: 'Tuns', hu: 'Vágás', en: 'Cut' },
      description: null,
      offers: { oxy: { price: 70, minutes: 30 }, peter: { price: 55, minutes: 30 } },
    },
  ],
}
const build = (path) => businessData(path, 'hu', i18n.getFixedT('hu'), priceList)

test('the services page lists each price with the barber who charges it', () => {
  const data = build('/services')
  expect(data.priceRange).toBe('55–70 RON')
  expect(data.hasOfferCatalog.itemListElement).toHaveLength(1)
  expect(data.hasOfferCatalog.itemListElement[0].itemListElement.map((o) => [o.offeredBy.name, o.price, o.itemOffered.name])).toEqual([
    ['Oxy', 70, 'Vágás'],
    ['Péter', 55, 'Vágás'],
  ])
})

test('the home page has no prices, and no price list at all is fine', () => {
  expect(JSON.stringify(build('/'))).not.toContain('"price')
  expect(businessData('/services', 'ro', i18n.getFixedT('ro'), null).hasOfferCatalog).toBeUndefined()
})
