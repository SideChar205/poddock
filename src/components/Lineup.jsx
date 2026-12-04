import Helmet from './Helmet.jsx'
import Traits from './Traits.jsx'
import * as C from '../game/career.js'

// pick the two drivers who race (out of your three): the reserve can step in for either race driver.
// Injured drivers can't race.
export default function Lineup({ c, lineup, onChange, locked = false }) {
  const swap = (out, inn) => onChange(lineup.map((id) => (id === out ? inn : id)))
  return (
    <div className="lineup">
      {c.team.drivers.map((id) => {
        const d = c.drivers[id]
        const on = lineup.includes(id)
        const hurt = C.isInjured(c, id)
        return (
          <div key={id} className={`lineup-card${on ? ' on' : ''}${hurt ? ' hurt' : ''}`}>
            <Helmet id={id} color={c.team.color} color2={c.team.color2} size={34} />
            <span className="lineup-who">
              <b>{d.name}</b>
              <span className="muted small">
                Pace {d.pace} · rating {C.driverRating(d)} · age {d.age}
              </span>
              <Traits traits={d.traits} short />
            </span>
            <span className="lineup-side">
              <span className={`lineup-tag ${hurt ? 'hurt' : on ? 'on' : ''}`}>{hurt ? `Injured: out ${d.injury.races} race${d.injury.races > 1 ? 's' : ''}` : on ? 'Racing' : 'Reserve'}</span>
              {!on && !hurt && !locked &&
                lineup.map((out) => (
                  <button key={out} className="btn small" onClick={() => swap(out, id)}>
                    Race instead of {c.drivers[out].name.split(' ').at(-1)}
                  </button>
                ))}
            </span>
          </div>
        )
      })}
    </div>
  )
}
