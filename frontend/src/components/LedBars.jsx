/**
 * The ceiling's LED bars as decoration. Each bar is placed by its left/top start point
 * (percentages of the parent) and its length; the parent must be `relative`.
 */
export default function LedBars({ bars, switchOn = false, clip = true, className = '' }) {
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${clip ? 'overflow-hidden' : ''} ${className}`}>
      {bars.map((bar, index) => (
        <span
          key={index}
          className={[
            'led-bar',
            bar.neon ? 'led-bar--neon' : '',
            switchOn ? 'led-bar--switch-on' : '',
          ].join(' ')}
          style={{
            left: bar.left,
            top: bar.top,
            width: bar.length,
            '--led-index': index,
          }}
        />
      ))}
    </div>
  )
}
