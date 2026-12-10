/*
  Runs after `vite build`: writes every public page in every language as finished HTML, so
  search engines and AI assistants that run no scripts can read it, plus the sitemap. The
  staff panel and the 404 page stay empty shells that the browser fills in.
*/
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const serverBuild = join(root, 'dist-ssr')

const { LANGUAGES, PAGES, ROUTES, loadAnswers, localizedPath, pageUrl, renderPage } = await import(
  pathToFileURL(join(serverBuild, 'entry-server.js'))
)
const OG_LOCALES = { ro: 'ro_RO', hu: 'hu_HU', en: 'en_GB' }

const escape = (text) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
// "<" could end the script element early.
const json = (data) => JSON.stringify(data).replaceAll('<', '\\u003c')

async function answersFromApi() {
  // The API machine sleeps when idle; the first call wakes it.
  for (let attempt = 1; ; attempt++) {
    try {
      return await loadAnswers()
    } catch (error) {
      if (attempt < 5) {
        await wait(attempt * 2000)
        continue
      }
      // A deploy without prices would be worse than keeping the previous one.
      if (process.env.VERCEL) throw error
      console.warn(`prerender: API not reachable (${error.message}), pages are written without its data`)
      return {}
    }
  }
}

function head(lang, page) {
  const { meta, structuredData, heroPhoto, shareImage } = page
  const tags = [
    `<title>${escape(meta.title)}</title>`,
    `<meta name="description" content="${escape(meta.description)}" />`,
    `<link rel="canonical" href="${meta.canonical}" />`,
    ...meta.alternates.map((a) => `<link rel="alternate" hreflang="${a.lang}" href="${a.href}" />`),
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="Oxyss" />',
    `<meta property="og:title" content="${escape(meta.title)}" />`,
    `<meta property="og:description" content="${escape(meta.description)}" />`,
    `<meta property="og:url" content="${meta.canonical}" />`,
    `<meta property="og:image" content="${shareImage}" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    `<meta property="og:locale" content="${OG_LOCALES[lang]}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
  ]
  if (heroPhoto) {
    tags.push(
      `<link rel="preload" as="image" imagesrcset="${heroPhoto.srcSet}" imagesizes="(width >= 64rem) 65vw, 100vw" fetchpriority="high" />`,
    )
  }
  for (const data of structuredData) tags.push(`<script type="application/ld+json">${json(data)}</script>`)
  return tags.join('\n    ')
}

const template = await readFile(join(dist, 'index.html'), 'utf8')
const HEAD = /<!-- page:start -->[\s\S]*<!-- page:end -->/
const ROOT = '<div id="root"></div>'
if (!HEAD.test(template) || !template.includes(ROOT)) throw new Error('prerender: index.html lost its markers')

async function write(file, html) {
  await mkdir(dirname(join(dist, file)), { recursive: true })
  await writeFile(join(dist, file), html)
}

const shell = template.replace(HEAD, () => '<title>Oxyss</title>\n    <meta name="robots" content="noindex, nofollow" />')
await write('staff.html', shell)
await write('404.html', shell)

const answers = await answersFromApi()
let count = 0
for (const lang of LANGUAGES) {
  for (const path of ROUTES) {
    const page = await renderPage(path, lang, answers)
    const data = `<script type="application/json" id="prefetched">${json(page.answers)}</script>`
    const html = template
      .replace('<html lang="ro">', `<html lang="${lang}">`)
      .replace(HEAD, () => head(lang, page))
      .replace(ROOT, () => `<div id="root">${page.html}</div>\n    ${data}`)
    const address = localizedPath(lang, path)
    await write(address === '/' ? 'index.html' : `${address.slice(1)}.html`, html)
    count++
  }
}

const urls = Object.keys(PAGES).flatMap((path) => {
  const alternates = [...LANGUAGES.map((l) => [l, pageUrl(l, path)]), ['x-default', pageUrl('ro', path)]]
    .map(([l, href]) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${href}"/>`)
    .join('\n')
  return LANGUAGES.map((lang) => `  <url>\n    <loc>${pageUrl(lang, path)}</loc>\n${alternates}\n  </url>`)
})
await write(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`,
)

await rm(serverBuild, { recursive: true })
console.log(`prerender: ${count} pages`)
