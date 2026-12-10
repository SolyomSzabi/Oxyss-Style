import type { TFunction } from 'i18next'

import type { ServiceCategory } from '../api/types.ts'
import { formatPrice } from './format.ts'
import { SHOP } from './shop.ts'
import type { PriceList } from './usePriceList.ts'

export interface FaqItem {
  id: string
  question: string
  answer: string
}

type MakeItem = (id: string, values?: Record<string, string>, answerKey?: string) => FaqItem

const MENS_CUT = 'men-s-haircut'

/**
 * Questions and answers as [{ id, question, answer }], for the services page and for its
 * schema.org data. Prices and names come from `priceList` (see usePriceList), so an answer
 * never contradicts the list above it; without the data those questions are left out.
 */
export function faqItems(t: TFunction, lang: string | undefined, priceList: PriceList | null): FaqItem[] {
  const item: MakeItem = (id, values = {}, answerKey = id) => ({
    id,
    question: t(`faq.${id}.q`),
    answer: t(answerKey === id ? `faq.${id}.a` : `faq.${id}.${answerKey}`, values),
  })
  return [
    priceItem(item, lang, priceList),
    whoItem(item, priceList),
    item('book', { phone: SHOP.phoneDisplay }),
    item('walkIn'),
    item('pay'),
    item('change', { phone: SHOP.phoneDisplay }),
    item('hours'),
    item('where'),
  ].filter((entry) => entry !== null)
}

function priceItem(item: MakeItem, lang: string | undefined, priceList: PriceList | null) {
  const cut = priceList?.services.find((s) => s.id === MENS_CUT)
  if (!priceList || !cut) return null
  const prices = priceList.barbers
    .flatMap((barber) => {
      const offer = cut.offers[barber.id]
      return offer ? [`${barber.name}: ${formatPrice(offer.price, lang)}`] : []
    })
    .join(', ')
  return item('price', { prices })
}

function whoItem(item: MakeItem, priceList: PriceList | null) {
  const names = (category: ServiceCategory) =>
    priceList?.barbers
      .filter((barber) => priceList.services.some((s) => s.category === category && s.offers[barber.id]))
      .map((barber) => barber.name)
      .join(', ')
  const women = names('women')
  const children = names('children')
  if (!women || !children) return null
  return item('who', { women, children }, women === children ? 'same' : 'each')
}
