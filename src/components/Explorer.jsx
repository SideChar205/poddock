import { useEffect, useMemo, useRef, useState } from 'react'
import { createScene } from './race3d.js'
import * as C from '../game/career.js'
import { createRace, qualifying, stepRace, command } from '../game/race.js'
import { whereIs } from '../game/location.js'
import { SERIES, TYRES } from '../game/series.js'
import { trackById, SEASON_TRACKS, raceLaps, suzukaV2, melbourneV2 } from '../game/tracks.js'

// The track explorer (?explore=<circuit id>): fly a free camera round a circuit to look at every detail, with or without a car
// driving on it. Drag to look round, W A S D to move, Q / E down / up, Shift to go fast. Nothing is saved.
const MOVE = 14 // metres per second at speed 1

export default function Explorer() {
  const q = new URLSearchParams(location.search)
  const trackDef = trackById(q.get('explore')) ?? SEASON_TRACKS.find((t) => t.official) ?? SEASON_TRACKS[0]
  const [withCar, setWithCar] = useState(q.get('car') === '1')
  const [fov, setFov] = useState(70)
  const [speed, setSpeed] = useState(1)
  const [lap, setLap] = useState(0)
  const [info, setInfo] = useState(null)
  const [live, setLive] = useState(null) // the car's data, where it is and the team radio (updated a few times a second)
  const canvasRef = useRef(null)
  const wrapRef = useRef(null)
  const sceneRef = useRef(null)
  const ui = useRef({})
  ui.current = { withCar, fov, speed }

  const race = useMemo(() => {
    let c = C.newCareer({ teamName: 'Test Racing', color: '#e11d48', color2: '#fde047', length: 'long', slot: 0 })
    c = { ...c, series: 'wgp' }
    const series = SERIES[c.series]
    const pre = C.strategyPresets(raceLaps(series, trackDef))
    let ent = C.entrants(c, [pre[0], pre[1]])
    const qq = qualifying({ series, track: trackDef, entrants: ent, seed: 3 })
    const by = Object.fromEntries(ent.map((e) => [e.id, e]))
    ent = qq.map((x) => by[x.id]).slice(0, 1)
    return createRace({ series, track: trackDef, entrants: ent, seed: 5, laps: 99 })
  }, [trackDef])

  useEffect(() => {
    const scene = createScene(canvasRef.current, { trackDef, cars: race.cars })
    sceneRef.current = scene
    setInfo(scene.trackInfo)
    const cam = scene.camera
    cam.mode = 'free'
    const go = (f, back = 0) => {
      const p = scene.trackAt(f)
      cam.free.x = p.x - Math.cos(p.yaw) * back
      cam.free.z = p.z - Math.sin(p.yaw) * back
      cam.free.y = p.y + 4
      cam.free.yaw = p.yaw
      cam.free.pitch = -0.12
    }
    scene.goTo = go
    go(0, 12)
    const fit = () => {
      const r = wrapRef.current.getBoundingClientRect()
      scene.resize(r.width, r.height)
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(wrapRef.current)
    // look and move
    const keys = new Set()
    const kd = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return
      keys.add(e.key.toLowerCase())
    }
    const ku = (e) => keys.delete(e.key.toLowerCase())
    let drag = null
    const cv = canvasRef.current
    const down = (e) => {
      drag = { x: e.clientX, y: e.clientY }
      cv.setPointerCapture(e.pointerId)
    }
    const move = (e) => {
      if (!drag) return
      cam.free.yaw += (e.clientX - drag.x) * 0.004
      cam.free.pitch = Math.max(-1.5, Math.min(1.5, cam.free.pitch - (e.clientY - drag.y) * 0.004))
      drag = { x: e.clientX, y: e.clientY }
    }
    const up = () => (drag = null)
    const wheel = (e) => {
      e.preventDefault()
      const f = cam.free
      const k = -e.deltaY * 0.02 * ui.current.speed
      f.x += Math.cos(f.yaw) * Math.cos(f.pitch) * k
      f.z += Math.sin(f.yaw) * Math.cos(f.pitch) * k
      f.y += Math.sin(f.pitch) * k
    }
    window.addEventListener('keydown', kd)
    window.addEventListener('keyup', ku)
    cv.addEventListener('pointerdown', down)
    cv.addEventListener('pointermove', move)
    cv.addEventListener('pointerup', up)
    cv.addEventListener('wheel', wheel, { passive: false })
    let last = performance.now()
    let raf = 0
    let lapAt = 0
    const loop = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const { withCar: car, fov: fv, speed: sp } = ui.current
      const f = cam.free
      f.fov = fv
      const v = MOVE * sp * (keys.has('shift') ? 4 : 1) * dt
      const fx = Math.cos(f.yaw)
      const fz = Math.sin(f.yaw)
      if (keys.has('w') || keys.has('arrowup')) {
        f.x += fx * Math.cos(f.pitch) * v
        f.z += fz * Math.cos(f.pitch) * v
        f.y += Math.sin(f.pitch) * v
      }
      if (keys.has('s') || keys.has('arrowdown')) {
        f.x -= fx * Math.cos(f.pitch) * v
        f.z -= fz * Math.cos(f.pitch) * v
        f.y -= Math.sin(f.pitch) * v
      }
      if (keys.has('a') || keys.has('arrowleft')) (f.x += fz * v), (f.z -= fx * v)
      if (keys.has('d') || keys.has('arrowright')) (f.x -= fz * v), (f.z += fx * v)
      if (keys.has('e')) f.y += v
      if (keys.has('q')) f.y -= v
      f.y = Math.max(0.3, f.y)
      cam.hideCars = !car
      if (car && !race.done) stepRace(race, dt)
      scene.update(race, dt)
      if (now - lapAt > 400) {
        lapAt = now
        const c = race.cars[0]
        setLap(((c.progress % 1) + 1) % 1)
        const t = scene.telemetryOf(c)
        setLive({
          kmh: Math.round(t.kmh), gear: t.gear, where: whereIs(trackDef, t.d), tyre: TYRES[c.tyre]?.name, tyreAge: c.tyreAge, ers: Math.round(c.ers ?? 0),
          lapNo: c.lap, box: c.boxNext, pit: c.pitTimer > 0, name: c.driver.name,
          radio: (race.radio ?? []).slice(-5),
        })
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      window.removeEventListener('keydown', kd)
      window.removeEventListener('keyup', ku)
      cv.removeEventListener('wheel', wheel)
      scene.dispose()
    }
  }, [trackDef, race])

  const jump = (f, back) => sceneRef.current?.goTo(f, back)
  const turns = info?.turns ?? []
  const zones = info?.drs?.zones ?? []
  const box = (tyre) => command(race, race.cars[0].id, { box: tyre })
  const pick = (id) => (location.href = `/?explore=${id}${withCar ? '&car=1' : ''}`)

  return (
    <div className="garage explorer" ref={wrapRef}>
      <canvas ref={canvasRef} />
      <div className="garage-panel">
        <div className="garage-title">
          <b>🗺 TRACK EXPLORER</b>
          <span>{trackDef.name}</span>
        </div>
        <section>
          <h2>Circuit</h2>
          <select className="explorer-select" value={trackDef.id} onChange={(e) => pick(e.target.value)}>
            <optgroup label="Official circuits">
              {SEASON_TRACKS.filter((t) => t.official).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="Test versions (local)">
              <option value={suzukaV2().id}>{suzukaV2().name}</option>
              <option value={melbourneV2().id}>{melbourneV2().name}</option>
            </optgroup>
            <optgroup label="Other circuits">
              {SEASON_TRACKS.filter((t) => !t.official).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </optgroup>
          </select>
          <div className="seg garage-seg" style={{ marginTop: 8 }}>
            <button className={`seg-btn${!withCar ? ' on' : ''}`} onClick={() => setWithCar(false)}>
              Empty track
            </button>
            <button className={`seg-btn${withCar ? ' on' : ''}`} onClick={() => setWithCar(true)}>
              With a car
            </button>
          </div>
        </section>
        <section>
          <h2>Fly</h2>
          <p className="garage-hint" style={{ marginTop: 0 }}>
            Drag to look · W A S D move · Q / E down / up · Shift fast · scroll to glide
          </p>
          <label className="garage-slider">
            <span>Speed</span>
            <input type="range" min={0.1} max={6} step={0.1} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} />
            <b>{speed}×</b>
          </label>
          <label className="garage-slider">
            <span>View (fov)</span>
            <input type="range" min={30} max={110} step={1} value={fov} onChange={(e) => setFov(Number(e.target.value))} />
            <b>{fov}</b>
          </label>
        </section>
        <section>
          <h2>Jump to</h2>
          <div className="garage-views">
            <button className="seg-btn" onClick={() => jump(0, 12)}>
              Start / finish
            </button>
            {info?.speedTrap && (
              <button className="seg-btn" onClick={() => jump(info.speedTrap.at, 12)}>
                Speed trap
              </button>
            )}
            {zones.map((z, i) => (
              <button key={i} className="seg-btn" onClick={() => jump(z.from, 12)}>
                DRS zone {i + 1}
              </button>
            ))}
            {turns.map((t) => (
              <button key={t.n} className="seg-btn" onClick={() => jump(t.at, 25)}>
                Turn {t.n}
              </button>
            ))}
          </div>
          <label className="garage-slider" style={{ marginTop: 8 }}>
            <span>Along lap</span>
            <input type="range" min={0} max={0.999} step={0.001} defaultValue={0} onChange={(e) => jump(Number(e.target.value), 12)} />
            <b />
          </label>
        </section>
        {withCar && (
          <>
            <section>
              <h2>Car</h2>
              <p className="garage-hint" style={{ marginTop: 0 }}>
                {live?.name}: {Math.round(lap * 100)}% round this lap (lap {live?.lapNo ?? 0}).
              </p>
              {live?.where && (
                <div className="explorer-where">
                  📍 {live.where.label} · sector {live.where.sector}
                </div>
              )}
              {live && (
                <p className="garage-hint">
                  {live.kmh} km/h · gear {live.gear} · {live.tyre} tyres, {live.tyreAge ?? 0} laps old · ERS {live.ers}%
                </p>
              )}
            </section>
            {!trackDef.v2 && (
            <section>
              <h2>Pit stop</h2>
              <div className="garage-views">
                {['soft', 'medium', 'hard'].map((t) => (
                  <button key={t} className={`seg-btn${live?.box === t ? ' on' : ''}`} onClick={() => box(t)}>
                    Box for {t}
                  </button>
                ))}
                <button className="seg-btn" onClick={() => box(null)}>
                  Stay out
                </button>
              </div>
              <p className="garage-hint">{live?.pit ? 'In the pits…' : live?.box ? `Coming in next lap for ${live.box} tyres.` : 'Out on track.'}</p>
            </section>
            )}
            <section>
              <h2>Team radio</h2>
              {(live?.radio ?? []).length === 0 && <p className="garage-hint" style={{ marginTop: 0 }}>Quiet on the radio…</p>}
              {(live?.radio ?? []).map((m) => (
                <p key={m.id} className="garage-hint" style={{ marginTop: 0 }}>
                  {m.who === 'team' ? '📻 ' : '🎙 '}
                  <b>{m.name}</b>: {m.text}
                </p>
              ))}
            </section>
          </>
        )}
      </div>
      <a className="btn small garage-back" href="/">
        ← Menu
      </a>
    </div>
  )
}
