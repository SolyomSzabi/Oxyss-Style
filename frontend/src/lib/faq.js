import { formatPrice } from './format.js'
import { SHOP } from './shop.js'

const MENS_CUT = 'men-s-haircut'

/**
 * Questions and answers as [{ id, question, answer }], for the services page and for its
 * schema.org data. Prices and names come from `priceList` (see usePriceList), so an answer
 * never contradicts the list above it; without the data those questions are left out.
 */
export function faqItems(t, lang, priceList) {
  const item = (id, values, answerKey = id) => ({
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
  ].filter(Boolean)
}

function priceItem(item, lang, priceList) {
  const cut = priceList?.services.find((s) => s.id === MENS_CUT)
  if (!cut) return null
  const prices = priceList.barbers
    .filter((barber) => cut.offers[barber.id])
    .map((barber) => `${barber.name}: ${formatPrice(cut.offers[barber.id].price, lang)}`)
    .join(', ')
  return item('price', { prices })
}

function whoItem(item, priceList) {
  const names = (category) =>
    priceList?.barbers
      .filter((barber) => priceList.services.some((s) => s.category === category && s.offers[barber.id]))
      .map((barber) => barber.name)
      .join(', ')
  const women = names('women')
  const children = names('children')
  if (!women || !children) return null
  return item('who', { women, children }, women === children ? 'same' : 'each')
}
