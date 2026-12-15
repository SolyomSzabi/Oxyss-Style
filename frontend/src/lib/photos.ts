const files = import.meta.glob<string>('../assets/*.{webp,jpg}', { eager: true, import: 'default' })

/**
 * `src` and `srcSet` of a salon photo by file name. Each is stored 1200 px wide and, as
 * `<name>-600.webp`, 600 px wide for phones; the ones that fill a phone's screen also
 * as `<name>-900.webp`. Say how wide it shows with `sizes`. A `<name>.jpg` is used as the
 * large one in place of the WebP: the camera's own JPEG keeps more detail than a re-encode.
 */
export function photo(name: string) {
  const large = files[`../assets/${name}.jpg`] ?? files[`../assets/${name}.webp`]
  const smaller = [600, 900]
    .filter((width) => files[`../assets/${name}-${width}.webp`])
    .map((width) => `${files[`../assets/${name}-${width}.webp`]} ${width}w`)
  return { src: large, srcSet: [...smaller, `${large} 1200w`].join(', ') }
}

const OWN_PORTRAIT = /\/barbers\/(oxy|peter)\.jpg$/

/**
 * `src` and `srcSet` of a barber's portrait. The address comes from the database and may
 * point anywhere; only the portraits in public/barbers also have smaller copies.
 */
export function portrait(url: string): { src: string; srcSet?: string } {
  if (!OWN_PORTRAIT.test(url)) return { src: url }
  const base = url.slice(0, -'.jpg'.length)
  return { src: url, srcSet: `${base}-160.webp 160w, ${base}-400.webp 400w, ${url} 800w` }
}
