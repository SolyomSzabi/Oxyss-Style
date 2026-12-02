import LedBars from './LedBars.jsx'

const BARS = [
  { left: '62%', top: '78%', length: '20%' },
  { left: '74%', top: '86%', length: '24%' },
  { left: '88%', top: '70%', length: '10%' },
]

/** The dark band at the top of inner pages: title, optional intro, three light bars. */
export default function PageHeader({ title, intro }) {
  return (
    <header className="relative overflow-hidden bg-wall text-led">
      <LedBars bars={BARS} />
      <div className="relative mx-auto max-w-6xl px-5 pt-16 pb-14 md:pt-24 md:pb-20">
        <h1 className="text-5xl font-bold md:text-6xl">{title}</h1>
        {intro && <p className="mt-5 max-w-[52ch] text-lg text-led-dim">{intro}</p>}
      </div>
    </header>
  )
}
