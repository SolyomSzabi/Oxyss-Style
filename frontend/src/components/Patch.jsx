const VARIANTS = {
  green: { fill: 'bg-racing-green text-bone', stitch: 'border-bone/70' },
  oxblood: { fill: 'bg-oxblood text-bone', stitch: 'border-bone/70' },
  mustard: { fill: 'bg-mustard text-ink', stitch: 'border-ink/55' },
}

/**
 * A round embroidered badge with a dashed stitch ring, like the patches on the leather
 * jacket. `variant` is green | oxblood | mustard. Pass the content as children: use
 * `<Patch.Big>` for the large slab-serif line inside it. Pass `as="a"` with `href` to
 * make it a link (e.g. tel:).
 */
export default function Patch({ variant = 'green', as: Tag = 'div', className = '', children, ...rest }) {
  const v = VARIANTS[variant] ?? VARIANTS.green
  return (
    <Tag
      className={`label relative grid size-28 place-items-center rounded-full p-3.5 text-center text-[0.78rem] leading-tight font-semibold tracking-[0.08em] shadow-[0_2px_0_rgb(0_0_0/0.25)] sm:size-[7.4rem] ${v.fill} ${className}`}
      {...rest}
    >
      <span aria-hidden="true" className={`pointer-events-none absolute inset-[5px] rounded-full border-2 border-dashed ${v.stitch}`} />
      <span className="relative">{children}</span>
    </Tag>
  )
}

/** The big slab-serif line inside a Patch. */
function Big({ children }) {
  return <b className="block font-display text-[1.05rem] leading-tight font-normal tracking-normal normal-case sm:text-xl">{children}</b>
}

Patch.Big = Big
