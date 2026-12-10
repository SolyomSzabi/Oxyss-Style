import { photo } from '../lib/photos.js'
import Reveal from './Reveal.jsx'

/**
 * A photo, uncovered when it scrolls into view, with an optional caption under it.
 * `name` is a file in assets (see lib/photos.js) and `sizes` how wide it shows.
 * `order` staggers photos that stand side by side.
 */
export default function Photo({ name, sizes, alt = '', caption, order = 0, imgClassName = '', className = '' }) {
  return (
    <Reveal as="figure" className={className}>
      <div className="cut-in overflow-hidden" style={{ '--i': order }}>
        <img {...photo(name)} sizes={sizes} alt={alt} loading="lazy" className={`block aspect-[4/5] w-full object-cover ${imgClassName}`} />
      </div>
      {caption && <figcaption className="mt-3 text-sm text-muted">{caption}</figcaption>}
    </Reveal>
  )
}
