import { useState } from 'react'
import * as C from '../game/career.js'
import { SERIES } from '../game/series.js'
import { SEASON_TRACKS, raceLaps } from '../game/tracks.js'
import { TRAITS } from '../game/traits.js'
import { TrackShape } from './HQ.jsx'

// The test lab: run a weekend with a throwaway team to try things out. Nothing here touches your saves.
export default function TestLab({ onStart, onBack, last }) {
  const [o, setO] = useState(
    last ?? {
      trackId: SEASON_TRACKS[0].id,
      series: 'wgp',
      car: 100,
      maxDrivers: true,
      grid: 'qualify',
      laps: 0,
      start: 'practice',
      traits: [[], []],
      weather: 'auto',
    },
  )
  const set = (k, v) => setO((x) => ({ ...x, [k]: v }))
  const toggleTrait = (k, t) =>
    setO((x) => {
      const tr = x.traits.map((a) => [...a])
      tr[k] = tr[k].includes(t) ? tr[k].filter((y) => y !== t) : [...tr[k], t]
      return { ...x, traits: tr }
    })
  const track = SEASON_TRACKS.find((t) => t.id === o.trackId)
  const series = SERIES[o.series]

  return (
    <div className="new-career">
      <div className="nc-card lab">
        <button className="link-btn" onClick={onBack}>
          ← Back
        </button>
        <h1>
          Test lab <span className="lab-tag">nothing is saved</span>
        </h1>
        <p className="muted">Run any weekend with a test team to try things out and look for bugs. Your careers aren’t touched.</p>

        <div className="lab-grid">
          <label className="field">
            <span>Circuit</span>
            <select value={o.trackId} onChange={(e) => set('trackId', e.target.value)}>
              <optgroup label="Official circuits (numbered turns, sectors, DRS, official laps)">
                {SEASON_TRACKS.filter((t) => t.official).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.flag} {t.name} · {t.facts.laps} laps
                  </option>
                ))}
              </optgroup>
              <optgroup label="Other circuits (open map data, no DRS yet)">
                {SEASON_TRACKS.filter((t) => !t.official).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.flag} {t.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          <div className="lab-track">{track && <TrackShape track={track} size={90} />}</div>
          <label className="field">
            <span>Series</span>
            <select value={o.series} onChange={(e) => set('series', e.target.value)}>
              {Object.values(SERIES).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Race laps {o.laps ? '' : `(${track?.official ? 'official' : 'series default'}: ${track ? raceLaps(series, track) : series.laps})`}</span>
            <input type="number" min={0} max={70} value={o.laps} onChange={(e) => set('laps', Math.max(0, Math.min(70, Number(e.target.value) || 0)))} />
          </label>
          <label className="field">
            <span>Your car: {o.car}</span>
            <input type="range" min={30} max={100} value={o.car} onChange={(e) => set('car', Number(e.target.value))} />
          </label>
          <label className="field check">
            <input type="checkbox" checked={o.maxDrivers} onChange={(e) => set('maxDrivers', e.target.checked)} />
            <span>Drivers and staff maxed out (99)</span>
          </label>
          <div className="field">
            <span>Start position</span>
            <div className="seg">
              {[
                ['qualify', 'Qualify'],
                ['pole', 'Front row'],
                ['back', 'Back row'],
              ].map(([k, l]) => (
                <button key={k} className={`seg-btn small${o.grid === k ? ' on' : ''}`} onClick={() => set('grid', k)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span>Weather</span>
            <div className="seg">
              {[
                ['auto', 'Real climate'],
                ['dry', 'Dry'],
                ['mixed', 'Shower'],
                ['wet', 'Wet'],
              ].map(([k, l]) => (
                <button key={k} className={`seg-btn small${(o.weather ?? 'auto') === k ? ' on' : ''}`} onClick={() => set('weather', k)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span>Start at</span>
            <div className="seg">
              {[
                ['practice', 'Practice'],
                ['strategy', 'Strategy'],
              ].map(([k, l]) => (
                <button key={k} className={`seg-btn small${o.start === k ? ' on' : ''}`} onClick={() => set('start', k)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="field-label">Driver traits (leave empty for random ones)</div>
        <div className="lab-traits">
          {[0, 1].map((k) => (
            <div key={k} className="lab-trait-col">
              <b>Driver {k + 1}</b>
              <div className="trait-picks">
                {Object.entries(TRAITS).map(([t, info]) => (
                  <button key={t} className={`trait-pick${o.traits[k].includes(t) ? ' on' : ''}`} onClick={() => toggleTrait(k, t)} title={info.what}>
                    {info.icon} {info.name}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <button className="btn primary big" onClick={() => onStart(o, C.testCareer(o))}>
          Start the test weekend
        </button>
        <a className="btn" href="/?garage=1" style={{ marginTop: 8, display: 'block', textAlign: 'center', textDecoration: 'none', color: 'inherit' }}>
          🔧 Garage: the car stopped, the 3D model, a solo run on any circuit
        </a>
      </div>
    </div>
  )
}
