import { TRAITS } from '../game/traits.js'

// a driver's traits as little badges (hover for what each one does)
export default function Traits({ traits = [], short = false }) {
  if (!traits?.length) return null
  return (
    <span className="traits">
      {traits.map((t) => (
        <span key={t} className="trait" title={`${TRAITS[t]?.name}: ${TRAITS[t]?.what}`}>
          {TRAITS[t]?.icon} {short ? '' : TRAITS[t]?.name}
        </span>
      ))}
    </span>
  )
}
