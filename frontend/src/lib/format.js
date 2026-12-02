const LOCALES = { ro: 'ro-RO', hu: 'hu-HU', en: 'en-GB' }

export function localeFor(lang) {
  return LOCALES[lang] ?? LOCALES.ro
}

/** A localized field from the API ({ ro, hu, en }), falling back to Romanian. */
export function localized(field, lang) {
  if (!field) return ''
  return field[lang] || field.ro || ''
}

export function formatPrice(amount, lang) {
  return new Intl.NumberFormat(localeFor(lang), {
    style: 'currency',
    currency: 'RON',
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount)
}
