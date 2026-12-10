const files = import.meta.glob('../assets/*.webp', { eager: true, import: 'default' })

/**
 * `src` and `srcSet` of a salon photo by file name. Each is stored 1200 px wide and, as
 * `<name>-600.webp`, 600 px wide for phones; say how wide it shows with `sizes`.
 */
export function photo(name) {
  const large = files[`../assets/${name}.webp`]
  const small = files[`../assets/${name}-600.webp`]
  return { src: large, srcSet: `${small} 600w, ${large} 1200w` }
}
