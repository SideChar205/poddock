import { useState } from 'react'
import { CAREERS, SERIES } from '../game/series.js'
import Showroom from '../components/Showroom.jsx'

const MAIN = ['#e11d48', '#dc2626', '#f97316', '#f59e0b', '#16a34a', '#0891b2', '#2563eb', '#1e3a8a', '#7c3aed', '#db2777', '#111827', '#f8fafc']
const SECOND = ['#fde047', '#f8fafc', '#111827', '#22d3ee', '#f97316', '#a3e635', '#f0abfc', '#ef4444']

export default function NewCareer({ slot, onStart, onBack }) {
  const [name, setName] = useState('')
  const [color, setColor] = useState(MAIN[0])
  const [color2, setColor2] = useState(SECOND[0])
  const [length, setLength] = useState('medium')
  const teamName = name.trim() || 'Paddock Racing'

  return (
    <div className="new-career">
      <div className="nc-card">
        <button className="link-btn" onClick={onBack}>
          ← Back
        </button>
        <h1>New career</h1>
        <p className="muted">Slot {slot}. Your team, your colours, and how long the climb should be.</p>

        <label className="field">
          <span>Team name</span>
          <input value={name} maxLength={24} placeholder="Paddock Racing" onChange={(e) => setName(e.target.value)} autoFocus />
        </label>

        <div className="nc-livery">
          <div>
            <div className="field-label">Main colour</div>
            <div className="swatches">
              {MAIN.map((c) => (
                <button key={c} className={`swatch${c === color ? ' on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={c} />
              ))}
            </div>
            <div className="field-label">Second colour</div>
            <div className="swatches">
              {SECOND.map((c) => (
                <button key={c} className={`swatch${c === color2 ? ' on' : ''}`} style={{ background: c }} onClick={() => setColor2(c)} aria-label={c} />
              ))}
            </div>
          </div>
          <div className="nc-preview">
            <Showroom color={color} color2={color2} height={200} zoom={1.25} />
            <div className="nc-team" style={{ color }}>
              {teamName}
            </div>
          </div>
        </div>

        <div className="field-label">Career length</div>
        <div className="lengths">
          {Object.entries(CAREERS).map(([id, c]) => (
            <button key={id} className={`length${id === length ? ' on' : ''}`} onClick={() => setLength(id)}>
              <b>{c.name}</b>
              <span>{c.blurb}</span>
              <div className="ladder">
                {c.tiers.map((t) => (
                  <i key={t} style={{ background: SERIES[t].color }} title={SERIES[t].name}>
                    {SERIES[t].short}
                  </i>
                ))}
              </div>
            </button>
          ))}
        </div>

        <button className="btn primary big" onClick={() => onStart({ teamName, color, color2, length, slot })}>
          Start the career
        </button>
      </div>
    </div>
  )
}
