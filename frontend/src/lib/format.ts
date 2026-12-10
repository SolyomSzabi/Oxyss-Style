import type { Lang } from '../api/types.ts'

const LOCALES: Record<Lang, string> = { ro: 'ro-RO', hu: 'hu-HU', en: 'en-GB' }

export function localeFor(lang: string | undefined) {
  return LOCALES[lang as Lang] ?? LOCALES.ro
}

/** A localized field from the API ({ ro, hu, en }), falling back to Romanian. */
export function localized(field: Partial<Record<string, string>> | null | undefined, lang: string | undefined) {
  if (!field) return ''
  return (lang && field[lang]) || field.ro || ''
}

export function formatPrice(amount: number, lang: string | undefined) {
  return new Intl.NumberFormat(localeFor(lang), {
    style: 'currency',
    currency: 'RON',
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount)
}
