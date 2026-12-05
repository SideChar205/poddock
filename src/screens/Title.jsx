import { useEffect, useState } from 'react'
import { SLOTS, loadAll, deleteSlot, listPlayers, getPlayer, setPlayer, saveInfo, onSaveStatus } from '../game/save.js'
import { SERIES, CAREERS } from '../game/series.js'
import { fmtMoney } from '../game/career.js'
import Showroom from '../components/Showroom.jsx'

// The first screen: the game's name, its version, who is playing, and their three save slots
export default function Title({ onContinue, onNew, onLab }) {
  const [confirm, setConfirm] = useState(null)
  const [player, setPlayerName] = useState(getPlayer)
  const [draft, setDraft] = useState(getPlayer)
  const [players, setPlayers] = useState([])
  const [saves, setSaves] = useState(null) // { 1: career | null, ... } once loaded
  const [info, setInfo] = useState(saveInfo)

  useEffect(() => onSaveStatus(setInfo), [])
  // the saves of whoever is playing (reloaded when they switch)
  useEffect(() => {
    let live = true
    setSaves(null)
    loadAll().then((s) => live && (setSaves(s), setInfo(saveInfo())))
    listPlayers().then((p) => live && setPlayers(p))
    return () => {
      live = false
    }
  }, [player])

  const switchPlayer = (e) => {
    e.preventDefault()
    const name = setPlayer(draft)
    setDraft(name)
    setPlayerName(name)
    setConfirm(null)
  }
  const remove = async (slot) => {
    setConfirm(null)
    await deleteSlot(slot)
    setSaves((s) => ({ ...s, [slot]: null }))
  }
  const first = saves && Object.values(saves).find(Boolean)

  return (
    <div className="title-screen">
      <div className="title-sky" />
      <div className="title-inner">
        <div className="logo">
          <span className="logo-mark">◤</span>PADDOCK
        </div>
        <p className="tagline">From the kart track to the World Grand Prix. You run the team.</p>
        <div className="title-car">
          <Showroom color={first?.team.color ?? '#e11d48'} color2={first?.team.color2 ?? '#fde047'} number={1} height={250} zoom={1.15} />
        </div>

        <form className="player-bar" onSubmit={switchPlayer}>
          <label>
            <span>Player</span>
            <input value={draft} maxLength={32} list="paddock-players" onChange={(e) => setDraft(e.target.value)} aria-label="Player name" />
          </label>
          <datalist id="paddock-players">
            {players.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
          <button className="btn small" type="submit" disabled={!draft.trim() || draft.trim() === player}>
            Switch player
          </button>
          <span className={`save-where ${info.mode ?? ''}`} title={info.mode === 'server' ? 'Saves are JSON files in the game’s data folder' : 'No save server found: saves stay in this browser'}>
            {info.mode === 'server' ? '💾 Saved on the game server' : info.mode === 'browser' ? '💾 Saved in this browser only' : '💾 …'}
            {info.status === 'error' ? ' · last save failed' : ''}
          </span>
        </form>

        <div className="slots">
          {SLOTS.map((slot) => {
            const c = saves?.[slot]
            return (
              <div key={slot} className={`slot${c ? '' : ' empty'}`} style={c ? { '--c': c.team.color, '--c2': c.team.color2 } : undefined}>
                <div className="slot-num">Slot {slot}</div>
                {!saves ? (
                  <div className="slot-empty">Loading…</div>
                ) : c ? (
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
            )
          })}
        </div>
        <button className="btn lab-btn" onClick={onLab} title="Try any circuit with a maxed-out test team. Nothing is saved.">
          🧪 Test lab
        </button>
        {/* test branch only: the garage (the 3D car model, the driver's eyes, a solo run on any circuit) */}
        <a className="btn lab-btn" href="/?garage=1" style={{ textDecoration: 'none', color: 'inherit', display: 'inline-block', marginLeft: 10 }} title="The car sitting still, the 3D model file, and a solo run on any circuit. Nothing is saved.">
          🔧 Garage
        </a>
        <a className="btn lab-btn" href="/?explore=1" style={{ textDecoration: 'none', color: 'inherit', display: 'inline-block', marginLeft: 10 }} title="Fly a free camera round any circuit, with or without a car. Nothing is saved.">
          🗺 Explore tracks
        </a>
        <div className="version">
          v{__APP_VERSION__} <span className="beta">BETA</span>
        </div>
      </div>
    </div>
  )
}
