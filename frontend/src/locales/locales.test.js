import { describe, expect, it } from 'vitest'

const files = import.meta.glob('./*/*.json', { eager: true, import: 'default' })
const sources = import.meta.glob(['../**/*.{js,jsx,ts,tsx}', '!../**/*.test.*'], {
  eager: true,
  query: '?raw',
  import: 'default',
})
const code = Object.values(sources).join('\n')
// t(`status.${value}`): every key under "status." counts as used.
const prefixes = [...new Set([...code.matchAll(/`([a-zA-Z.]+\.)\$\{/g)].map((match) => match[1]))]

const PLURAL = /_(zero|one|two|few|many|other)$/

function keys(node, prefix = '') {
  return Object.entries(node).flatMap(([name, value]) =>
    typeof value === 'object' ? keys(value, `${prefix}${name}.`) : [`${prefix}${name}`.replace(PLURAL, '')],
  )
}

const keysOf = (lang, namespace) => [...new Set(keys(files[`./${lang}/${namespace}.json`]))].sort()

function isUsed(key) {
  if (prefixes.some((prefix) => key.startsWith(prefix))) return true
  return new RegExp(`(?<![\\w.])${key.replaceAll('.', '\\.')}(?![\\w.])`).test(code)
}

describe.each(['translation', 'staff', 'demo'])('%s texts', (namespace) => {
  it.each(['hu', 'en'])('has the same keys in ro and %s', (lang) => {
    expect(keysOf(lang, namespace)).toEqual(keysOf('ro', namespace))
  })

  it('has no text that nothing shows', () => {
    expect(keysOf('ro', namespace).filter((key) => !isUsed(key))).toEqual([])
  })
})
