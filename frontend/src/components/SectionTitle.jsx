import Reveal from './Reveal.jsx'

/** The large heading of a home page section, uncovered when it scrolls into view. */
export default function SectionTitle({ id, className = '', children }) {
  return (
    <Reveal as="h2" id={id} className={`text-4xl md:text-6xl ${className}`}>
      <span className="cut-in block">{children}</span>
    </Reveal>
  )
}
