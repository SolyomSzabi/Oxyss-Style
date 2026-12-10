// Parsing of the price and duration inputs of an offer (see OfferRow).
/** Empty text -> null (use the default), a valid number, or undefined when invalid. */
export function parsePrice(text: string): number | null | undefined {
  const value = text.trim().replace(',', '.')
  if (value === '') return null
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(value)) return undefined
  const number = Number(value)
  return number <= 10000 ? number : undefined
}

export function parseDuration(text: string): number | null | undefined {
  const value = text.trim()
  if (value === '') return null
  if (!/^\d{1,3}$/.test(value)) return undefined
  const number = Number(value)
  return number >= 5 && number <= 480 && number % 5 === 0 ? number : undefined
}

