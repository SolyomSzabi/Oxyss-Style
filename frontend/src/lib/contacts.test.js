import { describe, expect, it } from 'vitest'

import { mailHref, telHref } from './contacts.ts'

describe('contact links', () => {
  it('builds tel: and mailto: links from valid values', () => {
    expect(telHref('+40741161016')).toBe('tel:+40741161016')
    expect(telHref('0741161016')).toBe('tel:0741161016')
    expect(mailHref('ana@example.com')).toBe('mailto:ana@example.com')
  })

  it('gives no link for anonymized or odd values', () => {
    expect(telHref(null)).toBeNull()
    expect(telHref('')).toBeNull()
    expect(telHref('javascript:alert(1)')).toBeNull()
    expect(mailHref(null)).toBeNull()
    expect(mailHref('a@b.c?cc=evil@x.com subject')).toBeNull()
    expect(mailHref('"><script>@x')).toBeNull()
  })
})
