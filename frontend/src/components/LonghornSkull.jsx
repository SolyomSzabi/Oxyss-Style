/**
 * The longhorn skull from the shop's reception desk, drawn as a single neon tube.
 * `glow` adds the light halo; `tone` picks the tube colour (neon or led white).
 */
export default function LonghornSkull({ className = '', glow = true, tone = 'neon', title }) {
  const color = tone === 'neon' ? 'var(--color-neon)' : 'var(--color-led)'
  const halo =
    tone === 'neon'
      ? 'drop-shadow(0 0 3px rgb(227 22 91 / 0.9)) drop-shadow(0 0 14px rgb(227 22 91 / 0.55))'
      : 'drop-shadow(0 0 3px rgb(234 240 255 / 0.9)) drop-shadow(0 0 12px rgb(234 240 255 / 0.45))'

  return (
    <svg
      viewBox="0 0 240 120"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : 'true'}
      aria-label={title}
      className={className}
      style={glow ? { filter: halo } : undefined}
    >
      <g fill="none" stroke={color} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
        {/* horns: a long sweep out from the poll, tips turned up */}
        <path d="M98 34 C78 26 52 34 30 26 C20 22 12 14 8 6 C16 16 26 24 40 30 C60 38 82 42 99 45" />
        <path d="M142 34 C162 26 188 34 210 26 C220 22 228 14 232 6 C224 16 214 24 200 30 C180 38 158 42 141 45" />
        {/* skull: broad brow narrowing to a long muzzle */}
        <path d="M98 32 C108 26 132 26 142 32 C146 40 145 48 141 56 C136 68 132 82 131 98 C130 108 110 108 109 98 C108 82 104 68 99 56 C95 48 94 40 98 32 Z" />
        {/* eye sockets */}
        <path d="M104 52 C108 48 114 50 115 56 C111 59 106 58 104 52 Z" />
        <path d="M136 52 C132 48 126 50 125 56 C129 59 134 58 136 52 Z" />
        {/* brow ridge and nostrils */}
        <path d="M120 34 L120 74" strokeWidth="2" opacity="0.7" />
        <path d="M114 96 C116 92 118 94 117 98" strokeWidth="2.4" />
        <path d="M126 96 C124 92 122 94 123 98" strokeWidth="2.4" />
      </g>
    </svg>
  )
}
