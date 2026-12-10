/** A photo with an optional caption under it. `aspect` is a Tailwind aspect class. */
export default function Photo({
  src,
  alt = '',
  caption,
  aspect = 'aspect-[4/5]',
  imgClassName = '',
  className = '',
}) {
  return (
    <figure className={className}>
      <img src={src} alt={alt} loading="lazy" className={`block w-full object-cover ${aspect} ${imgClassName}`} />
      {caption && <figcaption className="mt-3 text-sm text-muted">{caption}</figcaption>}
    </figure>
  )
}
