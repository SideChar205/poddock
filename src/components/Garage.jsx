import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { loadCarModel, applyCarModel, eyeOf, steerFront } from './scene/carModel.js'
import { driverCfg } from './scene/f1driver.js'
import { makeCar } from './scene/car.js'
import { SEASON_TRACKS, suzukaV2, melbourneV2 } from '../game/tracks.js'

// The garage: the car sitting still with the engine off (no sound, nothing moving), to check the car model on its own.
// Open it with ?garage=1 (or from the Test lab). The camera can sit at the driver's eyes, or look from outside; you can hide
// the driver to see the empty cockpit, and turn the steering wheel. Nothing here is saved.
const VIEWS = [
  ['eyes', "Driver's eyes"],
  ['front', 'Front'],
  ['side', 'Side'],
  ['back', 'Rear 3/4'],
  ['top', 'Top'],
  ['orbit', 'Orbit (drag)'],
]

export default function Garage() {
  const canvasRef = useRef(null)
  const stateRef = useRef({})
  const [view, setView] = useState('eyes')
  const [driver, setDriver] = useState(true)
  const [body, setBody] = useState(true)
  const [seat, setSeat] = useState({ ...driverCfg })
  const [steer, setSteer] = useState(0)
  const [tilt, setTilt] = useState(-10) // how the steering wheel is mounted (degrees)
  const [wheelInfo, setWheelInfo] = useState(null)
  const [eye, setEye] = useState({ x: 0.3, y: 0.8, fov: 78, pitch: -3 })
  const [source, setSource] = useState('file') // the 3D model file; falls back to the code-built car only if the file is missing
  const [note, setNote] = useState('')
  const [trackId, setTrackId] = useState(SEASON_TRACKS[0].id)
  const [laps, setLaps] = useState(30)
  const ui = useRef({})
  ui.current = { view, body, driver, seat, steer, eye, source, tilt }

  useEffect(() => {
    const renderer = new THREE.WebGLRenderer({ canvas: canvasRef.current, antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#aab2bd')
    const pmrem = new THREE.PMREMGenerator(renderer)
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = env
    scene.environmentIntensity = 0.7
    pmrem.dispose()
    scene.add(new THREE.HemisphereLight('#ffffff', '#6b7280', 1.2))
    const key = new THREE.DirectionalLight('#ffffff', 2.2)
    key.position.set(3, 8, 5)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    const sh = key.shadow.camera
    sh.left = sh.bottom = -6
    sh.right = sh.top = 6
    scene.add(key)
    // the garage: a concrete floor, the back wall with a dark doorway, and a stripe where the car stops
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: '#7b828d', roughness: 0.9 }))
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    scene.add(floor)
    const wallMat = new THREE.MeshStandardMaterial({ color: '#d7dbe1', roughness: 0.95 })
    const back = new THREE.Mesh(new THREE.BoxGeometry(24, 6, 0.3), wallMat)
    back.position.set(0, 3, -7)
    scene.add(back)
    for (const s of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6, 16), wallMat)
      side.position.set(s * 12, 3, 0)
      scene.add(side)
    }
    const door = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.4), new THREE.MeshStandardMaterial({ color: '#1f2933', roughness: 0.7 }))
    door.position.set(0, 1.7, -6.84)
    scene.add(door)
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(8, 0.12), new THREE.MeshBasicMaterial({ color: '#f8fafc' }))
    stripe.rotation.x = -Math.PI / 2
    stripe.position.set(0.3, 0.01, 0)
    scene.add(stripe)

    const car = makeCar({ color: '#e11d48', color2: '#fde047', number: 16, highlight: false, newCockpit: true })
    car.userData.setTyre('medium')
    car.rotation.y = Math.PI / 2 // nose towards the viewer's right is +x; turn so the nose faces the room
    car.rotation.y = 0
    scene.add(car)

    // LOCAL TEST ONLY: the 3D model files in public/models (git ignores them: the licences are not cleared and the car carries a
    // real team's branding). They are loaded by scene/carModel.js, the same way as in a race.
    let fileModel = null
    let loading = false
    let failed = false // the model file is missing: only then is the code-built car shown
    const loadFile = async () => {
      loading = true
      setNote('Loading the model files...')
      const t = await loadCarModel()
      if (!t) {
        setNote('Could not load public/models/car.glb')
        failed = true
        setSource('code')
      } else {
        const holder = new THREE.Group()
        applyCarModel(holder, { color: '#e11d48', color2: '#fde047' })
        holder.userData.setNear(true)
        fileModel = holder
        scene.add(holder)
        setEye((e) => ({ ...e, x: +eyeOf(t.wheelAt).x.toFixed(2), y: +eyeOf(t.wheelAt).y.toFixed(2) }))
        setNote('Car model loaded')
      }
      loading = false
    }
    const camera = new THREE.PerspectiveCamera(60, 1.6, 0.05, 200)
    stateRef.current = { orbit: { a: -0.6, h: 0.35, r: 7 } }
    const o = stateRef.current.orbit

    const fit = () => {
      const w = canvasRef.current.clientWidth
      const h = canvasRef.current.clientHeight
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    fit()
    window.addEventListener('resize', fit)

    let drag = null
    const down = (e) => (drag = { x: e.clientX, y: e.clientY })
    const move = (e) => {
      if (!drag) return
      o.a -= (e.clientX - drag.x) * 0.006
      o.h = Math.max(-0.05, Math.min(1.4, o.h + (e.clientY - drag.y) * 0.006))
      drag = { x: e.clientX, y: e.clientY }
      if (ui.current.view !== 'orbit') setView('orbit')
    }
    const up = () => (drag = null)
    const wheel = (e) => {
      e.preventDefault()
      o.r = Math.max(2, Math.min(14, o.r * (1 + Math.sign(e.deltaY) * 0.08)))
    }
    const cv = canvasRef.current
    cv.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    cv.addEventListener('wheel', wheel, { passive: false })

    const centre = new THREE.Vector3(0.3, 0.5, 0)
    let raf = 0
    const loop = () => {
      const { view: v, steer: st, eye: e, source: src } = ui.current
      if (!fileModel && !loading && !failed) loadFile()
      car.visible = failed
      if (fileModel) {
        fileModel.visible = src === 'file'
        Object.assign(driverCfg, ui.current.seat)
        fileModel.userData.syncDriver?.()
        fileModel.userData.setBody?.(ui.current.body)
        fileModel.userData.setDriver?.(ui.current.driver, v === 'eyes')
        fileModel.userData.tiltWheel?.((ui.current.tilt * Math.PI) / 180)
        // the slider: 0 straight, negative turns left, positive turns right (the game's own angles are left-positive, hence the minus)
        fileModel.userData.turnWheel?.((-st * Math.PI) / 180) // the model's steering wheel follows the slider too
        if (fileModel.userData.steers) steerFront(fileModel.userData.steers, (-st * Math.PI) / 180 / 10) // and the front wheels (a tenth of the wheel's angle)
        if (!ui.current.info && fileModel.userData.wheelInfo) {
          ui.current.info = true
          setWheelInfo(fileModel.userData.wheelInfo)
        }
      }
      car.userData.setSteer((-st * Math.PI) / 180)
      const inside = v === 'eyes'
      if (inside) {
        // the driver's eyes (the code-built fallback car's driver: the helmet is left out)
        if (failed) for (const part of car.userData.driver.userData.head) part.visible = false
        camera.fov = e.fov
        camera.updateProjectionMatrix()
        camera.position.set(e.x, e.y, 0)
        const p = (e.pitch * Math.PI) / 180
        camera.lookAt(e.x + 30, e.y + Math.tan(p) * 30, 0)
      } else {
        camera.fov = 40
        camera.updateProjectionMatrix()
        let a = o.a
        let h = o.h
        let r = o.r
        if (v === 'front') [a, h, r] = [Math.PI / 2 + 0.35, 0.18, 7]
        if (v === 'side') [a, h, r] = [0, 0.1, 8]
        if (v === 'back') [a, h, r] = [-Math.PI / 2 - 0.55, 0.3, 8]
        if (v === 'top') [a, h, r] = [0.001, 1.38, 7]
        if (v !== 'orbit') Object.assign(o, { a, h, r })
        camera.position.set(centre.x + Math.sin(a) * Math.cos(h) * r, centre.y + Math.sin(h) * r, centre.z + Math.cos(a) * Math.cos(h) * r)
        camera.lookAt(centre)
      }
      renderer.render(scene, camera)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', fit)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      cv.removeEventListener('pointerdown', down)
      cv.removeEventListener('wheel', wheel)
      env.dispose()
      renderer.dispose()
    }
  }, [])

  const slider = (label, key, min, max, step) => (
    <label className="garage-slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={eye[key]} onChange={(e) => setEye({ ...eye, [key]: Number(e.target.value) })} />
      <b>{eye[key]}</b>
    </label>
  )
  const seg = (items, value, onPick) => (
    <div className="seg garage-seg">
      {items.map(([k, label]) => (
        <button key={k} className={`seg-btn${value === k ? ' on' : ''}`} onClick={() => onPick(k)}>
          {label}
        </button>
      ))}
    </div>
  )

  return (
    <div className="garage">
      <canvas ref={canvasRef} />
      <div className="garage-panel">
        <div className="garage-title">
          <b>🔧 GARAGE</b>
          <span>car stopped · engine off</span>
        </div>
        <section>
          <h2>Driver</h2>
          {seg([['on', 'Driver in'], ['off', 'Driver out']], driver ? 'on' : 'off', (k) => setDriver(k === 'on'))}
          {seg([['on', 'Car body on'], ['off', 'Car body off']], body ? 'on' : 'off', (k) => setBody(k === 'on'))}
          {[['Seat back', 'back', -0.2, 0.3, 0.01], ['Seat height', 'height', -0.15, 0.15, 0.01], ['Lean back', 'lean', 15, 50, 1]].map(([label, key, min, max, step]) => (
            <label key={key} className="garage-slider">
              <span>{label}</span>
              <input type="range" min={min} max={max} step={step} value={seat[key]} onChange={(e) => setSeat({ ...seat, [key]: Number(e.target.value) })} />
              <b>{seat[key]}</b>
            </label>
          ))}
        </section>
        <section>
          <h2>Camera</h2>
          <div className="garage-views">
            {VIEWS.map(([k, label]) => (
              <button key={k} className={`seg-btn${view === k ? ' on' : ''}`} onClick={() => setView(k)}>
                {label}
              </button>
            ))}
          </div>
          {view === 'orbit' && <p className="garage-hint">Drag to turn round the car, scroll to zoom.</p>}
        </section>
        {view === 'eyes' && (
          <section>
            <h2>Driver eyes</h2>
            {slider('Forward', 'x', 0, 1, 0.01)}
            {slider('Height', 'y', 0.5, 1.2, 0.01)}
            {slider('View (fov)', 'fov', 50, 100, 1)}
            {slider('Look pitch', 'pitch', -12, 6, 1)}
          </section>
        )}
        <section>
          <h2>Steering wheel</h2>
          <label className="garage-slider">
            <span>Angle (− left, + right)</span>
            <input type="range" min={-135} max={135} step={1} value={steer} onChange={(e) => setSteer(Number(e.target.value))} />
            <b>{steer}°</b>
          </label>
          <label className="garage-slider">
            <span>Mounting tilt</span>
            <input type="range" min={-60} max={60} step={1} value={tilt} onChange={(e) => setTilt(Number(e.target.value))} />
            <b>{tilt}°</b>
          </label>
          {wheelInfo && (() => {
            const [ax, ay] = wheelInfo.axis
            const face = (Math.atan2(ay, -ax) * 180) / Math.PI // elevation of the column's direction (towards the driver), before the tilt slider
            const eff = face - tilt
            return (
              <p className="garage-hint">
                Column axis {wheelInfo.axis.map((v) => v.toFixed(2)).join(' / ')} (x forward, y up, z side)<br />
                Face points {Math.abs(Math.round(eff))}° {eff < 0 ? 'down' : 'up'} from straight back (model file: {Math.abs(Math.round(face))}° {face < 0 ? 'down' : 'up'})<br />
                Wheel size {Math.round(wheelInfo.width * 100)} × {Math.round(wheelInfo.height * 100)} cm · centre at x {wheelInfo.centre[0].toFixed(2)}, y {wheelInfo.centre[1].toFixed(2)} m<br />
                In a race: ×10 the front wheels' angle, lock ±135°, 5 rad/s hands
              </p>
            )
          })()}
        </section>
      </div>
      <a className="btn small garage-back" href="/">
        ← Menu
      </a>
      <a className="btn small garage-back" style={{ right: 100 }} href="/?explore=1">
        🗺 Explore tracks
      </a>
      <div className="garage-go">
        <h2>Go out on track</h2>
        <p>Just this car on the circuit, with the race cameras. Nothing is saved.</p>
        <select value={trackId} onChange={(e) => setTrackId(e.target.value)}>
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
        <label className="garage-laps">
          <span>Laps</span>
          <input type="number" min={1} max={99} value={laps} onChange={(e) => setLaps(Math.max(1, Math.min(99, Number(e.target.value) || 1)))} />
        </label>
        <a className="btn primary big" href={`/?testrace=${trackId}&solo=1&laps=${laps}`}>
          Go out ▶
        </a>
      </div>
      {note && <div className="garage-note">{note}</div>}
    </div>
  )
}
