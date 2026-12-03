import { useState } from 'react'
import { SLOTS, loadSlot, deleteSlot } from '../game/save.js'
import { SERIES, CAREERS } from '../game/series.js'
import { fmtMoney } from '../game/career.js'
import Showroom from '../components/Showroom.jsx'

// The first screen: the game's name, its version, and the three save slots
export default function Title({ onContinue, onNew, onLab }) {
  const [, setTick] = useState(0)
  const [confirm, setConfirm] = useState(null)
  const [saves] = useState(() => SLOTS.map((s) => ({ slot: s, c: loadSlot(s) })))

  const remove = (slot) => {
    deleteSlot(slot)
    setConfirm(null)
    const i = saves.findIndex((x) => x.slot === slot)
    saves[i] = { slot, c: null }
    setTick((t) => t + 1)
  }

  return (
    <div className="title-screen">
      <div className="title-sky" />
      <div className="title-inner">
        <div className="logo">
          <span className="logo-mark">◤</span>PADDOCK
        </div>
        <p className="tagline">From the kart track to the World Grand Prix. You run the team.</p>
        <div className="title-car">
          <Showroom color={saves.find((x) => x.c)?.c.team.color ?? '#e11d48'} color2={saves.find((x) => x.c)?.c.team.color2 ?? '#fde047'} number={1} height={250} zoom={1.15} />
        </div>
        <div className="slots">
          {saves.map(({ slot, c }) => (
            <div key={slot} className={`slot${c ? '' : ' empty'}`} style={c ? { '--c': c.team.color, '--c2': c.team.color2 } : undefined}>
              <div className="slot-num">Slot {slot}</div>
              {c ? (
                <>
                  <div className="slot-team">{c.team.name}</div>
                  <div className="slot-series" style={{ '--s': SERIES[c.series].color }}>
                    {SERIES[c.series].name}
                  </div>
                  <div className="slot-meta">
                    Season {c.season} · {c.phase === 'season' ? `Round ${c.round + 1}/${c.calendar.length}` : c.phase === 'preseason' ? 'Pre-season' : c.phase === 'gameover' ? 'Game over' : 'Season over'}
                  </div>
                  <div className="slot-meta">
                    {fmtMoney(c.team.budget)} · {CAREERS[c.length].name} career
                  </div>
                  <div className="slot-btns">
                    <button className="btn primary" onClick={() => onContinue(c)}>
                      Continue
                    </button>
                    {confirm === slot ? (
                      <button className="btn danger" onClick={() => remove(slot)}>
                        Really delete?
                      </button>
                    ) : (
                      <button className="btn" onClick={() => setConfirm(slot)}>
                        Delete
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="slot-empty">Empty</div>
                  <button className="btn primary" onClick={() => onNew(slot)}>
                    New career
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
        <button className="btn lab-btn" onClick={onLab} title="Try any circuit with a maxed-out test team. Nothing is saved.">
          🧪 Test lab
        </button>
        <div className="version">
          v{__APP_VERSION__} <span className="beta">BETA</span>
        </div>
      </div>
    </div>
  )
}
