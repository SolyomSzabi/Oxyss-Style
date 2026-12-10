/*
  Links for customer contact details. The values come from the backend, which already
  validates them (phone: optional +, 9 to 15 digits; email: EmailStr); they are still
  encoded, and anything that does not look right gets no link at all.
*/
const PHONE = /^\+?\d{9,15}$/
const EMAIL = /^[^\s@<>"']+@[^\s@<>"']+$/

/** tel: link, or null. A leading + is valid in a tel: URI, so it stays as it is. */
export function telHref(phone: string | null | undefined) {
  if (typeof phone !== 'string' || !PHONE.test(phone)) return null
  return `tel:${encodeURIComponent(phone).replace(/%2B/g, '+')}`
}

/** mailto: link, or null. */
export function mailHref(email: string | null | undefined) {
  if (typeof email !== 'string' || !EMAIL.test(email)) return null
  return `mailto:${encodeURIComponent(email).replace(/%40/g, '@')}`
}
