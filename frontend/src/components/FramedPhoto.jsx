/**
 * A photo in a cream frame with a thin ink outline and a hard offset shadow.
 * `caption` adds a figcaption inside the frame. `aspect` is a Tailwind aspect class;
 * `imgClassName` tunes the crop (e.g. `object-top`). Children render over the photo
 * (e.g. a sticker-like Patch) outside the clipped frame. `onInk` swaps the ink shadow for a
 * mustard one, which stays visible on dark bands.
 */
export default function FramedPhoto({
  src,
  alt = '',
  caption,
  aspect = 'aspect-[4/5]',
  imgClassName = '',
  className = '',
  loading = 'lazy',
  onInk = false,
  children,
}) {
  return (
    <figure className={`relative ${className}`}>
      <div
        className={`border-2 bg-bone p-2 ${
          onInk
            ? 'border-bone shadow-[6px_6px_0_var(--color-mustard)] md:shadow-[10px_12px_0_var(--color-mustard)]'
            : 'border-ink shadow-[6px_6px_0_var(--color-ink)] md:shadow-[10px_12px_0_var(--color-ink)]'
        }`}
      >
        <img src={src} alt={alt} loading={loading} className={`block w-full object-cover ${aspect} ${imgClassName}`} />
        {caption && <figcaption className="px-1 pt-2 pb-1.5 text-[0.9rem] text-ink">{caption}</figcaption>}
      </div>
      {children}
    </figure>
  )
}
