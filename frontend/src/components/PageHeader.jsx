import LedBars from './LedBars.jsx'

const BARS = [
  { left: '58%', top: '70%', length: '22%', color: 'pink' },
  { left: '72%', top: '80%', length: '26%', color: 'white' },
  { left: '86%', top: '64%', length: '12%', color: 'green' },
  { left: '66%', top: '90%', length: '14%', color: 'red' },
]

/** The dark band at the top of inner pages: title, optional intro, coloured light bars, neon edge. */
export default function PageHeader({ title, intro }) {
  return (
    <header className="neon-edge-b relative overflow-hidden bg-ink text-bone">
      <LedBars bars={BARS} />
      <div className="relative site-container pt-14 pb-14 md:pt-20 md:pb-20">
        <h1 className="text-4xl sm:text-5xl md:text-6xl">{title}</h1>
        {intro && <p className="mt-5 max-w-[52ch] text-lg text-bone">{intro}</p>}
      </div>
    </header>
  )
}
