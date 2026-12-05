import { useEffect, useRef, useState } from 'react'
import { createScene, CAMERAS } from './race3d.js'
import { createEngineSound } from './engineSound.js'
import Traits from './Traits.jsx'
import SetupPanel from './SetupPanel.jsx'
import { WeatherNow } from './Weather.jsx'
import { stepRace, command, timing, leaderLap, fmtLap } from '../game/race.js'
import { TYRES, PUSH } from '../game/series.js'
import { whereIs } from '../game/location.js'
import { trackById } from '../game/tracks.js'

const SPEEDS = [1, 2, 4, 8]

export const TyreDot = ({ tyre, age }) => (
  <span className="tyre-dot" style={{ '--t': TYRES[tyre].color }} title={`${TYRES[tyre].name}${age !== undefined ? `, ${age} laps old` : ''}`}>
    {TYRES[tyre].short}
  </span>
)
const gapText = (row) => {
  if (row.car.dnf) return 'OUT'
  if (row.pos === 1) return row.car.finished ? 'WINNER' : 'Leader'
  if (row.lapsDown >= 1) return `+${row.lapsDown} lap${row.lapsDown > 1 ? 's' : ''}`
  return `+${row.gap.toFixed(1)}`
}
const secs = (t) => (t === null || t === undefined ? '—' : t.toFixed(3))
// purple: fastest of anyone; green: the driver's own best
const sectorClass = (race, car, k, t) => (t === null ? '' : race.bestSectors[k] !== null && t <= race.bestSectors[k] + 1e-6 ? 'purple' : car.bestSectors[k] !== null && t <= car.bestSectors[k] + 1e-6 ? 'green' : 'yellow')
// tyre temperature colours: blue cold, green in the window, orange/red hot
const tempColor = (t) => (t < 85 ? '#60a5fa' : t < 112 ? '#4ade80' : t < 120 ? '#fb923c' : '#ef4444')
const brakeColor = (t) => (t < 350 ? '#60a5fa' : t < 850 ? '#fbbf24' : t < 1000 ? '#fb923c' : '#ef4444')

// The live race: the 3D view plus timing, your pit wall and the speed / camera controls
const PROGRAMMES = [
  ['setup', 'Set-up work', 'Try set-up changes: a faster car all weekend'],
  ['long', 'Long run', 'Run on used tyres: learn how they wear (less wear in the race)'],
  ['quali', 'Quali sim', 'Fresh softs, flat out: quicker and fewer mistakes in qualifying'],
]
const clockText = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`

// testDay: a private test (only your cars, labelled TEST DAY); knowledgeOf(car): what the team knows about the
// circuit's set-up right now (0..100), for the engineer's advice on the pit wall
export default function RaceView({ race: initial, trackDef, onFinish, debug = false, testDay = false, knowledgeOf = null, manualStart = false, startExtra = null }) {
  const practice = !!initial.practice
  const canvasRef = useRef(null)
  const wrapRef = useRef(null)
  const raceRef = useRef(initial)
  const sceneRef = useRef(null)
  const speedRef = useRef(1)
  const [speed, setSpeed] = useState(1)
  const [camMode, setCamMode] = useState('tv')
  const [mapFollow, setMapFollow] = useState(false) // the track map follows the car
  const [follow, setFollow] = useState(() => initial.cars.find((c) => c.isPlayer)?.id ?? initial.cars[0].id)
  const followRef = useRef(follow)
  const [snap, setSnap] = useState(0) // bumps a few times a second to redraw the timing
  const [boxFor, setBoxFor] = useState(null) // which of your drivers is choosing tyres for a stop
  const [toasts, setToasts] = useState([])
  const [compact, setCompact] = useState(true) // the telemetry starts folded away, to see more of the race (▴ opens it)
  // a small window starts with the team radio folded away, and the panels can all be hidden to see the race (Panels button)
  const smallScreen = typeof window !== 'undefined' && (window.innerHeight < 900 || window.innerWidth < 1100)
  const [radioOpen, setRadioOpen] = useState(!smallScreen) // the team radio panel
  const [hud, setHud] = useState(true) // the timing tower, radio and pit wall cards
  const radioListRef = useRef(null)
  const seenEvent = useRef(0)
  // the start: five red lights come on one by one, then all go out
  const startRef = useRef({ phase: initial.t > 0 || initial.practice ? 'racing' : 'lights', at: null, lit: 0, hold: 0.6 + Math.random() * 1.4 })
  // manualStart (the test page): the lights wait for the Start button, and the button waits for the 3D model, so nothing runs while it loads
  const [waiting, setWaiting] = useState(manualStart && !(initial.t > 0 || initial.practice))
  const waitingRef = useRef(waiting)
  waitingRef.current = waiting
  const [modelReady, setModelReady] = useState(!manualStart)
  const [lights, setLights] = useState(initial.t > 0 || initial.practice ? -1 : 0) // -1: racing, 0..5 lit, 6: just went out
  // live numbers per car: speed, gear, revs, throttle, brake, brake temperatures
  const live = useRef({})
  const fpsRef = useRef({ frames: 0, at: performance.now(), fps: 0 })
  const soundRef = useRef(null)
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem('paddock.muted') === '1'
    } catch {
      return false
    }
  })
  const mutedRef = useRef(muted)

  useEffect(() => {
    const scene = createScene(canvasRef.current, { trackDef, cars: raceRef.current.cars })
    sceneRef.current = scene
    const readyTimer = manualStart ? setInterval(() => { if (scene.modelReady()) { setModelReady(true); clearInterval(readyTimer) } }, 250) : null
    const sound = createEngineSound()
    soundRef.current = sound
    sound?.setMuted(mutedRef.current)
    sound?.resume()
    scene.follow(followRef.current)
    const fit = () => {
      const r = wrapRef.current.getBoundingClientRect()
      scene.resize(r.width, r.height)
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(wrapRef.current)
    let last = performance.now()
    let lastUi = 0
    let raf = 0
    const loop = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const race = raceRef.current
      const st = startRef.current
      if (st.phase === 'lights' && waitingRef.current) {
        st.at = null
      } else if (st.phase === 'lights') {
        if (st.at === null) st.at = now
        const el = (now - st.at) / 1000 - 0.8
        const lit = Math.max(0, Math.min(5, Math.floor(el / 0.9) + 1))
        if (lit !== st.lit) {
          st.lit = lit
          scene.setLights(lit)
          setLights(lit)
        }
        if (el > 5 * 0.9 + st.hold) {
          st.phase = 'go'
          st.goAt = now
          scene.setLights(0)
          setLights(6)
        }
      } else {
        if (st.phase === 'go' && now - st.goAt > 1600) {
          st.phase = 'racing'
          setLights(-1)
        }
        if (!race.done) stepRace(race, dt * speedRef.current)
      }
      scene.update(race, dt)
      // live telemetry (from the 3D view's speed for each car)
      for (const c of race.cars) {
        const t = scene.telemetryOf(c)
        const l = live.current[c.id] ?? (live.current[c.id] = { kmh: 0, gear: 'N', brake: 320, prev: 0 })
        const decel = dt > 0 ? (l.prev - t.kmh / 3.6) / dt : 0
        l.prev = t.kmh / 3.6
        const target = 300 + Math.max(0, decel) * 19
        l.brake += (target - l.brake) * Math.min(1, dt * (target > l.brake ? 3 : 0.6))
        l.kmh = t.kmh
        l.gear = t.gear
        l.rpm = t.rpm
        l.throttle = t.throttle
        l.brake01 = t.brake
        l.d = t.d
        l.wheel = t.wheel
        l.wheelsOff = t.wheelsOff
        l.hasLimits = t.hasLimits
        l.front = t.front
        l.curve = t.curve
      }
      // the engine you hear is the car the camera follows (closer cameras are louder)
      if (sound) {
        const fc = race.cars.find((c) => c.id === followRef.current)
        const l = live.current[followRef.current]
        const mode = scene.mode
        const near = { cockpit: 1, onboard: 1, rear: 0.9, chase: 0.75, tv: 0.4, heli: 0.25, map: 0.12 }[mode] ?? 0.5
        if (st.phase === 'lights') sound.update({ rpm: 7000 + Math.random() * 3500, throttle: 0.5, kmh: 0, near })
        else if (fc && l) sound.update({ rpm: l.rpm, throttle: l.throttle, kmh: l.kmh, near, running: !fc.dnf && !(fc.finished && l.kmh < 5) })
      }
      fpsRef.current.frames++
      if (now - fpsRef.current.at > 1000) {
        fpsRef.current.fps = Math.round((fpsRef.current.frames * 1000) / (now - fpsRef.current.at))
        fpsRef.current.frames = 0
        fpsRef.current.at = now
      }
      if (now - lastUi > 200) {
        lastUi = now
        setSnap((s) => s + 1)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      clearInterval(readyTimer)
      cancelAnimationFrame(raf)
      ro.disconnect()
      scene.dispose()
      sound?.dispose()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // new race events become short messages on screen
  useEffect(() => {
    const fresh = raceRef.current.events.filter((e) => e.id > seenEvent.current)
    if (!fresh.length) return
    seenEvent.current = fresh.at(-1).id
    const keep = fresh.filter((e) => e.kind !== 'overtake' || raceRef.current.cars.find((c) => c.id === e.car)?.isPlayer || Math.random() < 0.35)
    if (keep.length) setToasts((t) => [...keep.map((e) => ({ ...e, born: Date.now() })), ...t].slice(0, 5))
  }, [snap])
  useEffect(() => {
    const t = setInterval(() => setToasts((list) => list.filter((e) => Date.now() - e.born < 5000)), 500)
    return () => clearInterval(t)
  }, [])

  const race = raceRef.current
  // practice: ordered by best lap; a race: by position on the road
  const rows = practice
    ? [...race.cars]
        .sort((a, b) => (a.bestLap ?? 1e9) - (b.bestLap ?? 1e9))
        .map((car, i, arr) => ({ car, pos: i + 1, gap: car.bestLap && arr[0].bestLap ? car.bestLap - arr[0].bestLap : null, interval: null, lapsDown: 0 }))
    : timing(race)
  const mine = race.cars.filter((c) => c.isPlayer)
  const lap = leaderLap(race)
  const flag = race.done ? 'finished' : race.checkered ? 'checkered' : race.sc ? 'sc' : 'green'
  const followed = race.cars.find((c) => c.id === follow)
  const fl = live.current[follow]
  const radioMsgs = (race.radio ?? []).slice(-8)
  const radioLive = radioMsgs.length > 0 && race.t - radioMsgs.at(-1).t < 5 // "on air" for a few seconds after a message
  const radioLast = radioMsgs.at(-1)?.id

  // keep the newest radio message in view
  useEffect(() => {
    const el = radioListRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [radioLast, radioOpen])

  const setSpeedTo = (s) => {
    speedRef.current = s
    setSpeed(s)
  }
  const skip = () => {
    const r = raceRef.current
    startRef.current.phase = 'racing'
    sceneRef.current?.setLights(0)
    setLights(-1)
    while (!r.done) stepRace(r, 30)
    setSnap((s) => s + 1)
  }
  const chooseCam = (m) => {
    setCamMode(m)
    // the cockpit cameras need the bottom of the screen: fold the telemetry away (the ▴ button brings it back)
    if (m === 'cockpit' || m === 'onboard' || m === 'rear') setCompact(true)
    sceneRef.current?.setCamera(m)
  }
  const toggleMute = () => {
    const m = !mutedRef.current
    mutedRef.current = m
    setMuted(m)
    soundRef.current?.resume()
    soundRef.current?.setMuted(m)
    try {
      localStorage.setItem('paddock.muted', m ? '1' : '0')
    } catch {
      /* storage unavailable */
    }
  }
  const followCar = (id) => {
    setFollow(id)
    followRef.current = id
    sceneRef.current?.follow(id)
  }
  const cmd = (id, c) => {
    command(raceRef.current, id, c)
    setBoxFor(null)
    setSnap((s) => s + 1)
  }

  return (
    <div className={`race-view${hud ? '' : ' hud-off'}`} onPointerDown={() => soundRef.current?.resume()}>
      <div className="race-canvas" ref={wrapRef}>
        <canvas ref={canvasRef} />
      </div>

      {/* top bar: lap, flag, speed, cameras */}
      <div className="race-top">
        <div className={`race-flag ${practice ? 'practice' : flag}`}>
          {practice ? (race.done ? 'SESSION OVER' : testDay ? 'TEST DAY' : 'FREE PRACTICE') : lights >= 0 && lights < 6 ? 'FORMATION' : flag === 'sc' ? 'SAFETY CAR' : flag === 'checkered' || flag === 'finished' ? 'CHEQUERED FLAG' : 'GREEN'}
        </div>
        {practice ? (
          <div className="race-lap">
            <b>{clockText(race.session - race.t)}</b> left
          </div>
        ) : (
          <div className="race-lap">
            LAP <b>{Math.min(lap, race.laps)}</b>/{race.laps}
          </div>
        )}
        <div className="race-track">
          {race.track.name}
          {race.track.official && <span className="official-tag" title="Set up from the official Formula 1 data: numbered turns, sectors, DRS and the speed trap">OFFICIAL</span>}
          {race.trap && <span className="trap-note" title="Fastest through the speed trap">TRAP {race.trap.kmh} km/h {race.cars.find((o) => o.id === race.trap.id)?.driver.short}</span>}
        </div>
        <WeatherNow rain={race.rain ?? 0} wet={race.wet ?? 0} />
        <div className="race-controls">
          {SPEEDS.map((s) => (
            <button key={s} className={`seg-btn${speed === s ? ' on' : ''}`} onClick={() => setSpeedTo(s)} title={s === 1 ? 'Real time' : `${s} times faster`}>
              {s}×
            </button>
          ))}
          <button className="seg-btn" onClick={skip} disabled={race.done} title="Simulate to the end">
            ⏭ Skip
          </button>
        </div>
        <div className="race-controls">
          <button className={`seg-btn${hud ? '' : ' on'}`} onClick={() => setHud((v) => !v)} title="Hide or show the timing tower, radio and pit wall cards">
            {hud ? '🗖 Panels' : '🗖 Show panels'}
          </button>
          <button className="seg-btn" onClick={toggleMute} title={muted ? 'Sound on' : 'Sound off'}>
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
        <div className="race-controls">
          {CAMERAS.map(([m, label]) => (
            <button key={m} className={`seg-btn${camMode === m ? ' on' : ''}`} onClick={() => chooseCam(m)}>
              {label}
            </button>
          ))}
          {camMode === 'map' && (
            <button
              className={`seg-btn${mapFollow ? ' on' : ''}`}
              onClick={() => {
                setMapFollow(!mapFollow)
                sceneRef.current?.setMapFollow(!mapFollow)
              }}
              title="Make the map follow the car (drag to move it, scroll to zoom, double-click to reset)"
            >
              {mapFollow ? '📍 Following' : '📍 Follow car'}
            </button>
          )}
        </div>
      </div>

      {debug && (
        <div className="debug-hud">
          TEST · {fpsRef.current.fps} fps · race time {Math.floor(race.t)}s · {race.cars.filter((c) => !c.dnf && !c.finished).length} running
          {race.cars.filter((c) => c.pitTimer > 0).length ? ` · ${race.cars.filter((c) => c.pitTimer > 0).length} in pits` : ''}
        </div>
      )}

      {waiting && (
        <div className="manual-start">
          {startExtra}
          <button className="btn" disabled={!modelReady} onClick={() => setWaiting(false)}>{modelReady ? 'Start race ▶' : 'Loading the 3D model…'}</button>
        </div>
      )}
      {/* the start lights */}
      {lights >= 0 && (
        <div className={`start-lights${lights === 6 ? ' out' : ''}`}>
          <div className="sl-row">
            {[0, 1, 2, 3, 4].map((k) => (
              <div key={k} className="sl-pod">
                <i className={lights > k && lights < 6 ? 'on' : ''} />
                <i className={lights > k && lights < 6 ? 'on' : ''} />
              </div>
            ))}
          </div>
          {lights === 6 && <div className="sl-go">LIGHTS OUT AND AWAY WE GO!</div>}
        </div>
      )}

      {/* live timing */}
      <div className="timing">
        {rows.map((r) => (
          <button
            key={r.car.id}
            className={`timing-row${r.car.isPlayer ? ' mine' : ''}${follow === r.car.id ? ' following' : ''}${r.car.dnf ? ' out' : ''}${r.car.drs ? ' drs' : ''}`}
            onClick={() => followCar(r.car.id)}
            title={r.car.drs ? `${r.car.driver.name}: DRS open` : 'Follow with the camera'}
          >
            <span className="t-pos">{r.pos}</span>
            <span className="t-bar" style={{ background: r.car.color }} />
            <span className="t-name">{r.car.driver.short}</span>
            <span className="t-gap">{practice ? (r.car.bestLap ? (r.pos === 1 ? fmtLap(r.car.bestLap) : `+${r.gap.toFixed(3)}`) : r.car.pitTimer > 0 ? 'PIT' : 'no time') : gapText(r)}</span>
            <span className="t-tyre">{!r.car.dnf && <TyreDot tyre={r.car.pitTimer > 0 ? r.car.newTyre : r.car.tyre} />}</span>
            <span className="t-pit">{practice ? r.car.laps ?? 0 : r.car.pitTimer > 0 ? 'PIT' : r.car.stops ? r.car.stops : ''}</span>
          </button>
        ))}
      </div>

      {/* race messages */}
      <div className="toasts">
        {toasts.map((e) => (
          <div key={e.id} className={`toast ${e.kind}`}>
            <span className="toast-lap">L{e.lap}</span> {e.text}
          </div>
        ))}
      </div>

      {/* team radio: your drivers and the pit wall talking */}
      <div className="radio">
        <button className="radio-head" onClick={() => setRadioOpen((v) => !v)} title={radioOpen ? 'Hide the team radio' : 'Show the team radio'}>
          <span className={`radio-dot${radioOpen && radioLive ? ' on' : ''}`} /> TEAM RADIO <em>{radioOpen ? '▾' : '▴'}</em>
        </button>
        {radioOpen && (
          <div className="radio-list" ref={radioListRef}>
            {radioMsgs.length === 0 && <div className="radio-empty">Quiet on the radio…</div>}
            {radioMsgs.map((m) => (
              <button key={m.id} className={`radio-msg ${m.who} ${m.mood}`} style={{ '--c': race.cars.find((c) => c.id === m.car)?.color }} onClick={() => followCar(m.car)} title="Follow this driver">
                <span className="radio-who">
                  {m.who === 'team' ? '📻' : <i className="radio-chip" />} {m.name}
                </span>
                <span className="radio-text">{m.text}</span>
                <span className="radio-lap">{practice ? '' : `L${m.lap}`}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* the followed car: TV-style speed graphic */}
      {followed && fl && !followed.dnf && !followed.finished && (
        <div className="speedo" style={{ '--c': followed.color }}>
          <div className="sp-name">
            <span className="sp-pos">P{rows.find((r) => r.car.id === follow)?.pos}</span> {followed.driver.name}
          </div>
          {(() => {
            const w = whereIs(trackById(race.track.id), fl.d ?? 0)
            return w && <div className="sp-where" title="Where this car is on the circuit">📍 {w.label} <em>S{w.sector}</em></div>
          })()}
          {fl.hasLimits && (
            <div className={`sp-limits ${fl.wheelsOff >= 4 ? 'off' : fl.wheelsOff > 0 ? 'part' : 'on'}`} title="Whether the car's four tyres are on the tarmac">
              {fl.wheelsOff >= 4 ? '⛔ OFF TRACK' : fl.wheelsOff > 0 ? `⚠ ${fl.wheelsOff} tyre${fl.wheelsOff > 1 ? 's' : ''} off` : '✅ On track'}
            </div>
          )}
          {Math.abs(fl.wheel ?? 0) >= 0 && fl.wheel !== undefined && (
            <div className="sp-wheel" title="Steering wheel angle (the wheel turns about ten times the front wheels' angle; lock about 135 degrees each way)">
              🎛 Wheel <b>{(() => { const d = Math.round((-(fl.wheel ?? 0) * 180) / Math.PI); return (d > 0 ? '+' : '') + d })()}°</b> {Math.abs(fl.wheel) < 0.035 ? 'straight' : fl.wheel > 0 ? 'left' : 'right'}
              <em>front {(Math.abs((fl.front ?? 0) * 180) / Math.PI).toFixed(1)}°</em>
            </div>
          )}
          <div className="sp-rpm">
            {Array.from({ length: 15 }, (_, i) => {
              const lit = (fl.rpm ?? 0) >= 6000 + i * 430
              return <i key={i} className={lit ? (i < 5 ? 'g' : i < 10 ? 'r' : 'b') : ''} />
            })}
          </div>
          <div className="sp-main">
            <div className="sp-pedals" title="Throttle and brake">
              <span className="ped">
                <em className="thr" style={{ height: `${(fl.throttle ?? 0) * 100}%` }} />
              </span>
              <span className="ped">
                <em className="brk" style={{ height: `${(fl.brake01 ?? 0) * 100}%` }} />
              </span>
            </div>
            <div className="sp-kmh">
              <b>{Math.round(fl.kmh)}</b>
              <span>km/h</span>
            </div>
            <div className="sp-gear">{fl.gear}</div>
          </div>
          <div className="sp-bars">
            <span>ERS</span>
            <i>
              <em style={{ width: `${followed.ers}%`, background: followed.ers < 15 ? '#ef4444' : '#facc15' }} />
            </i>
          </div>
        </div>
      )}

      {/* your pit wall, with live telemetry */}
      <div className="pitwall">
        {mine.map((c) => {
          const row = rows.find((r) => r.car.id === c.id)
          const idx = rows.indexOf(row)
          const life = TYRES[c.tyre].life * race.laps
          const wear = Math.min(1, c.tyreAge / life)
          const l = live.current[c.id] ?? { brake: 320, kmh: 0 }
          const T = c.tyreTemp
          const corners = [
            ['FL', T + 3],
            ['FR', T - 1],
            ['RL', T + 5],
            ['RR', T + 1],
          ]
          const ahead = rows[idx - 1]
          const behind = rows[idx + 1]
          return (
            <div key={c.id} className={`pw-card${c.dnf ? ' out' : ''}`} style={{ '--c': c.color }}>
              <div className="pw-head">
                <span className="pw-pos">P{row.pos}</span>
                <span className="pw-name">
                  {c.driver.flag} {c.driver.name} <Traits traits={c.driver.traits} short />
                </span>
                <button className="pw-follow" onClick={() => setCompact((v) => !v)} title={compact ? 'Show telemetry' : 'Hide telemetry'}>
                  {compact ? '▴' : '▾'}
                </button>
                <button className="pw-follow" onClick={() => followCar(c.id)} title="Follow">
                  🎥
                </button>
              </div>
              {c.dnf ? (
                <p className="pw-out">Retired: {c.dnf}</p>
              ) : c.finished ? (
                <p className="pw-out">Finished P{row.pos}</p>
              ) : (
                <>
                  {!compact && (
                  <>
                  <div className="tele">
                    <div className="tele-car" title="Tyre temperature (°C) and pressure (psi)">
                      {corners.map(([k, t]) => (
                        <div key={k} className={`tc tc-${k}`} style={{ '--tc': tempColor(t) }}>
                          <b>{Math.round(t)}°</b>
                          <span>{(17.5 + t * 0.055).toFixed(1)}</span>
                        </div>
                      ))}
                      <div className="tc-body">
                        <TyreDot tyre={c.tyre} age={c.tyreAge} />
                      </div>
                    </div>
                    <div className="tele-side">
                      <div className="tl">
                        <span>Tyre wear</span>
                        <b style={{ color: wear > 0.9 ? '#ef4444' : wear > 0.65 ? '#f59e0b' : '#4ade80' }}>{Math.round(wear * 100)}%</b>
                        <em className="tl-sub">{c.tyreAge} laps</em>
                      </div>
                      <div className="tl">
                        <span>Fuel</span>
                        <b>{c.fuel.toFixed(1)} kg</b>
                      </div>
                      <div className="tl">
                        <span>ERS</span>
                        <i className="tl-bar">
                          <em style={{ width: `${c.ers}%`, background: c.ers < 15 ? '#ef4444' : '#facc15' }} />
                        </i>
                        <b>{Math.round(c.ers)}%</b>
                      </div>
                      <div className="tl">
                        <span>Brakes</span>
                        <b style={{ color: brakeColor(l.brake) }}>{Math.round(l.brake)}°</b>
                        <em className="tl-sub">{Math.round(l.kmh)} km/h</em>
                      </div>
                    </div>
                  </div>
                  <div className="sectors">
                    {[0, 1, 2].map((k) => {
                      const cur = c.sectorTimes[k]
                      const t = cur ?? (k >= c.sector ? c.lastSectors[k] : null)
                      return (
                        <div key={k} className={`sec ${sectorClass(race, c, k, t)}${cur === null && k >= c.sector ? ' old' : ''}`}>
                          <span>S{k + 1}</span>
                          <b>{secs(t)}</b>
                        </div>
                      )
                    })}
                  </div>
                  </>
                  )}
                  {c.damage && (
                    <div className="damage">⚠ {c.damage.kind === 'puncture' ? 'Puncture! Box now for new tyres' : 'Front wing damaged: box for a new nose (it costs time every lap)'}</div>
                  )}
                  <div className="pw-laps">
                    <span>Last {c.lastLap ? fmtLap(c.lastLap) : '—'}</span>
                    <span>Best {c.bestLap ? fmtLap(c.bestLap) : '—'}</span>
                  </div>
                  <div className="pw-laps gaps">
                    <span>{practice ? `Laps: ${c.laps ?? 0}` : ahead && !ahead.car.dnf && row.interval !== null ? `▲ ${ahead.car.driver.short} ${row.interval.toFixed(1)}s` : '—'}</span>
                    <span>{practice ? `P${row.pos} on times` : behind && !behind.car.dnf && behind.interval !== null ? `▼ ${behind.car.driver.short} ${behind.interval.toFixed(1)}s` : '—'}</span>
                  </div>
                  {practice ? (
                    <div className="programme">
                      <div className="pw-row">
                        {PROGRAMMES.map(([k, label, tip]) => (
                          <button key={k} className={`seg-btn small${c.program === k ? ' on' : ''}`} onClick={() => cmd(c.id, { program: k })} title={tip}>
                            {label}
                          </button>
                        ))}
                      </div>
                      {c.pitTimer > 0 ? (
                        <span className="pw-small pitting">{c.garageStart ? 'In the garage, waiting to go out…' : `In the pits: fitting ${TYRES[c.newTyre].name}s…`}</span>
                      ) : c.boxNext ? (
                        <span className="pw-small boxing">Coming in for {TYRES[c.boxNext].name}s</span>
                      ) : c.outLap ? (
                        <span className="pw-small">Out lap…</span>
                      ) : null}
                      {[
                        ['setup', 'Set-up'],
                        ['tyres', 'Tyre data'],
                        ['quali', 'Quali prep'],
                      ].map(([k, label]) => (
                        <div key={k} className="tl">
                          <span>{label}</span>
                          <i className="tl-bar">
                            <em style={{ width: `${c.data[k]}%`, background: c.data[k] >= 100 ? '#22c55e' : '#38bdf8' }} />
                          </i>
                          <b>{c.data[k]}%</b>
                        </div>
                      ))}
                      {c.setup && (
                        <SetupPanel
                          compact
                          setup={c.setupNext ?? c.setup}
                          pending={!!c.setupNext}
                          track={trackDef}
                          knowledge={knowledgeOf ? knowledgeOf(c) : 0}
                          onChange={(s) => cmd(c.id, { setup: s })}
                        />
                      )}
                    </div>
                  ) : (
                  <>
                  <div className="pw-row">
                    {Object.entries(PUSH).map(([k, p]) => (
                      <button key={k} className={`seg-btn small${c.push === k ? ' on' : ''} push-${k}`} onClick={() => cmd(c.id, { push: k })}>
                        {p.name}
                      </button>
                    ))}
                    {c.push === 'push' && c.ers <= 0 && <span className="pw-small warn-txt">Battery flat</span>}
                    {race.drs && (c.drs ? <span className="pw-small drs-open" title="Rear wing open: quicker down the straight, easier to pass">DRS open</span> : c.drsOk?.some(Boolean) && <span className="pw-small drs-ready" title="Within a second at the detection point: DRS in the next zone">DRS ready</span>)}
                  </div>
                  <div className="pw-row orders">
                    {[
                      [null, 'Race', 'Race normally'],
                      ['attack', '⚔ Attack', 'Go for the overtake: more (and braver) attempts, overtake mode on the battery. More risk of contact.'],
                      ['defend', '🛡 Defend', 'Cover the inside: much harder to pass, but it costs battery and heats the tyres.'],
                      ['hold', 'Hold', 'Hold position: no attacking (team orders, or saving the car).'],
                    ].map(([k, label, tip]) => (
                      <button key={label} className={`seg-btn small order-${k ?? 'race'}${(c.order ?? null) === k ? ' on' : ''}`} onClick={() => cmd(c.id, { order: k })} title={tip}>
                        {label}
                      </button>
                    ))}
                  </div>
                  {c.order === 'attack' && (
                    <div className="pw-small order-note">
                      {c.ers <= 5
                        ? 'Battery flat: no overtake mode until it recharges'
                        : c.chasing
                          ? `Attacking ${race.cars.find((o) => o.id === c.chasing)?.driver.short}: overtake mode on`
                          : 'Pushing to catch the car ahead'}
                    </div>
                  )}
                  {c.order === 'defend' && <div className="pw-small order-note">{c.underAttack ? 'Under attack: covering the inside' : 'Ready to defend'}</div>}
                  <div className="pw-row">
                    {c.pitTimer > 0 ? (
                      <span className="pw-small pitting">In the pits…</span>
                    ) : c.boxNext ? (
                      <>
                        <span className="pw-small boxing">BOX this lap: {TYRES[c.boxNext].name}</span>
                        <button className="seg-btn small" onClick={() => cmd(c.id, { box: null })}>
                          Cancel
                        </button>
                      </>
                    ) : boxFor === c.id ? (
                      <>
                        {Object.keys(TYRES).map((t) => (
                          <button key={t} className="seg-btn small" onClick={() => cmd(c.id, { box: t })}>
                            <TyreDot tyre={t} />
                          </button>
                        ))}
                        <button className="seg-btn small" onClick={() => setBoxFor(null)}>
                          ✕
                        </button>
                      </>
                    ) : (
                      <>
                        <button className="seg-btn small box-btn" onClick={() => setBoxFor(c.id)}>
                          📻 Box
                        </button>
                        {c.plan[0] && (
                          <span className="pw-small">
                            Plan: lap {c.plan[0].lap} → {TYRES[c.plan[0].tyre].name}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                  </>
                  )}
                </>
              )}
            </div>
          )
        })}
      </div>

      {race.done && (
        <div className="race-done">
          <h2>{practice ? '🏁 Session over' : `🏁 ${race.cars.find((c) => c.id === race.order[0]).driver.name} wins!`}</h2>
          <button className="btn primary big" onClick={() => onFinish(race)}>
            {practice ? (testDay ? 'See the test report' : 'See the practice report') : 'See the results'}
          </button>
        </div>
      )}
    </div>
  )
}
