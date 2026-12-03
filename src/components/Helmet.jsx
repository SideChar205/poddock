// A driver's helmet, drawn in their team's colours with a design of their own (picked from their id).
const DESIGNS = 6
const hash = (s) => {
  let h = 5
  for (const ch of String(s)) h = (h * 33 + ch.charCodeAt(0)) % 100003
  return h
}

export default function Helmet({ id = 'x', color = '#e11d48', color2 = '#fde047', size = 40, title }) {
  const h = hash(id)
  const design = h % DESIGNS
  const accent = ['#f8fafc', '#111827', '#22d3ee', '#f97316', '#a3e635'][(h >> 3) % 5]
  const clip = `hc${h}`
  return (
    <svg className="helmet" width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={title ?? 'Helmet'}>
      {title && <title>{title}</title>}
      <defs>
        <clipPath id={clip}>
          <path d="M8 40 C8 18 22 6 38 6 C52 6 60 18 60 32 L60 46 C60 52 56 56 50 56 L18 56 C12 56 8 50 8 40 Z" />
        </clipPath>
        <linearGradient id={`${clip}g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".35" />
          <stop offset=".5" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".25" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect width="64" height="64" fill={color} />
        {design === 0 && <path d="M0 30 L64 22 L64 30 L0 38 Z" fill={color2} />}
        {design === 1 && (
          <>
            <rect x="26" y="0" width="7" height="64" fill={color2} />
            <rect x="35" y="0" width="3" height="64" fill={accent} />
          </>
        )}
        {design === 2 && <circle cx="22" cy="28" r="12" fill={color2} />}
        {design === 3 && <path d="M0 18 Q32 34 64 14 L64 22 Q32 42 0 26 Z" fill={color2} />}
        {design === 4 && (
          <>
            <path d="M10 56 L40 6 L50 6 L20 56 Z" fill={color2} />
            <path d="M24 56 L54 6 L58 6 L28 56 Z" fill={accent} />
          </>
        )}
        {design === 5 && (
          <>
            <rect y="44" width="64" height="12" fill={color2} />
            <rect y="40" width="64" height="3" fill={accent} />
          </>
        )}
        <rect width="64" height="64" fill={`url(#${clip}g)`} />
      </g>
      {/* visor */}
      <path d="M30 26 C40 22 54 23 60 28 L60 38 C52 36 40 36 30 38 Z" fill="#0b1220" />
      <path d="M33 27 C42 24 52 25 57 28" stroke="#93c5fd" strokeWidth="1.5" fill="none" opacity=".7" />
      <path d="M8 40 C8 18 22 6 38 6 C52 6 60 18 60 32 L60 46 C60 52 56 56 50 56 L18 56 C12 56 8 50 8 40 Z" fill="none" stroke="rgba(0,0,0,.45)" strokeWidth="1.5" />
    </svg>
  )
}
