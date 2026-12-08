import RacingStripes from './RacingStripes.jsx'

/** The dark band at the top of inner pages: title, racing stripes, optional intro, mustard trim. */
export default function PageHeader({ title, intro }) {
  return (
    <header className="trim-b relative overflow-hidden bg-ink text-bone">
      <div className="relative site-container pt-9 pb-10 md:pt-20 md:pb-20">
        <h1 className="text-4xl sm:text-5xl md:text-6xl">{title}</h1>
        <RacingStripes tone="dark" className="mt-5" />
        {intro && <p className="mt-4 max-w-[52ch] text-bone md:mt-5 md:text-lg">{intro}</p>}
      </div>
    </header>
  )
}
