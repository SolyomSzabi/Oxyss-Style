import { describe, expect, it } from 'vitest'

import { patchDiff } from './patchDiff.ts'

describe('patchDiff', () => {
  const original = { name: 'Amy', image_url: null, sort_order: 1, active: true, label: { ro: 'a', hu: 'b', en: 'c' } }

  it('returns only the changed fields', () => {
    const current = { ...original, name: 'Amy B', sort_order: 1 }
    expect(patchDiff(original, current, ['name', 'image_url', 'sort_order', 'active'])).toEqual({ name: 'Amy B' })
  })

  it('compares objects by content and keeps cleared values as null', () => {
    expect(patchDiff(original, { ...original, label: { ro: 'a', hu: 'b', en: 'c' } }, ['label'])).toEqual({})
    expect(patchDiff(original, { ...original, label: { ro: 'x', hu: 'b', en: 'c' } }, ['label'])).toEqual({
      label: { ro: 'x', hu: 'b', en: 'c' },
    })
    expect(patchDiff({ image_url: 'https://x.test/a.jpg' }, { image_url: null }, ['image_url'])).toEqual({ image_url: null })
  })

  it('is empty when nothing changed', () => {
    expect(patchDiff(original, { ...original }, ['name', 'active'])).toEqual({})
  })
})
