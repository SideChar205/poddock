// The 3D race scene (three.js): the circuit and its surroundings, the cars and the cameras.
// It only draws: every frame it reads where each car is from the race simulation.
//
// The simulation counts a lap as "share of the lap time". To draw, that is turned into "share of the distance"
// with the circuit's speed profile, so cars brake into corners and fly down the straights.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { pointAt } from '../game/geometry.js'
import { distanceAt, speedAt } from '../game/profile.js'
import { trackGeometry } from '../game/tracks.js'
import { PIT_LANE, PIT_LIMIT_MS } from '../game/race.js'
import { dressCar, carModel, eyeOf, steerFront } from './scene/carModel.js'
import { addScenery, sceneryOf, snapHeights } from './scene/sceneryModel.js'
import { makeCar, carNumber } from './scene/car.js'
import { ribbon, trackIndex, TRACK_WIDTH } from './scene/ribbon.js'
import { bridgeHeight, roadSlope } from '../game/elevation.js'
import { gearbox } from './engineSound.js'
import { buildWorld } from './scene/world.js'
import { createRain, createSpray, createSkyWeather } from './scene/weather.js'
import { themeOf } from './scene/themes.js'
import { buildSafetyCar } from './scene/safetyCar.js'

const HALF = TRACK_WIDTH / 2
// a circuit made from a 3D model has its own road width: cars and the racing line are squeezed to fit on it

// which side of the track is the inside (the pit lane goes there)
function insideSign(track) {
  let area = 0
  const pts = track.pts
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    area += a[0] * b[1] - b[0] * a[1]
  }
  return area > 0 ? 1 : -1
}

export const CAMERAS = [
  ['tv', 'TV'],
  ['chase', 'Chase'],
  ['cockpit', 'Cockpit'],
  ['onboard', 'Onboard'],
  ['rear', 'Rear'],
  ['heli', 'Heli'],
  ['map', 'Track map'],
]
const IN_CAR = { cockpit: true, onboard: true, rear: true }

// ---------- the scene ----------
export function createScene(canvas, { trackDef, cars }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  // the track map: drag to move it, the wheel to zoom, double-click to reset (set up below, once the camera exists)
  const mapInput = { drag: null }
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.outputColorSpace = THREE.SRGBColorSpace

  const theme = themeOf(trackDef)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(theme.sky[1])
  const fog = new THREE.Fog(theme.sky[1], theme.fog[0], theme.fog[1])
  scene.fog = fog
  const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 12000)
  scene.add(camera)
  const safety = buildSafetyCar() // the Mercedes-AMG GT 63 PRO 4MATIC+, out in front of the field behind the safety car
  scene.add(safety)
  const sc3 = { on: false, lead: 0 }
  // soft reflections of a bright sky on the cars' paint (and a little fill light everywhere)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environment = envTex
  scene.environmentIntensity = theme.night ? 0.18 : 0.38
  pmrem.dispose()

  const hemi = new THREE.HemisphereLight(theme.hemi[0], theme.hemi[1], theme.hemi[2])
  scene.add(hemi)
  const sun = new THREE.DirectionalLight(theme.sun[0], theme.sun[1])
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.near = 10
  sun.shadow.camera.far = 2000
  sun.shadow.bias = -0.0002
  sun.shadow.normalBias = 0.02
  const sc = sun.shadow.camera
  scene.add(sun)
  scene.add(sun.target)

  const track = trackGeometry(trackDef)
  const L = track.length
  const index = trackIndex(track)
  // which side the pits go: the side with the most room alongside the start of the lap (other parts of the circuit
  // can run close by); where it's tight the pits are built more compactly
  const room = (side) => {
    let worst = Infinity
    const pd = distanceAt(track, PIT_LANE)
    for (let f = -0.01; f <= pd + 0.01; f += pd / 40)
      for (const off of [20, 32, 44]) {
        const p = pointAt(track, f)
        worst = Math.min(worst, index.dist(p.x + p.nx * off * side, p.y + p.ny * off * side, (f + 1) % 1, 120, 3))
      }
    return worst
  }
  const natural = insideSign(track)
  const roomIn = room(natural)
  const roomOut = room(-natural)
  const inside = trackDef.pitSide ?? (roomOut > roomIn + 8 ? -natural : natural) // a circuit made from a 3D model says which side its pits are on (+1: right of the way the cars go)
  const compact = Math.max(roomIn, roomOut) < 28
  const PIT_OFFSET = compact ? 17 : 24 // how far the pit lane is from the track centre
  const pitD = distanceAt(track, PIT_LANE) // where the pit lane ends (share of the distance)
  const ramp = 80 / L
  const LANE_IN = HALF + 2.4 // the middle of the pit entry / exit lane, alongside the track
  const pitOff = (f) => {
    const t = f < ramp ? f / ramp : f > pitD - ramp ? (pitD - f) / ramp : 1
    const e = Math.max(0, Math.min(1, t))
    const s = e * e * (3 - 2 * e)
    return inside * (LANE_IN + s * (PIT_OFFSET - LANE_IN))
  }
  const sceneBefore = scene.children.length
  const world = buildWorld({ scene, track, theme, inside, pitOff, pitD, cars, index, pitOffset: PIT_OFFSET, compact })

  // a circuit with a 3D scenery model (Suzuka version 2): the model takes the place of the code-built scenery
  let sceneryRoot = null
  let sceneryDone = !trackDef.v2 // false until the circuit's 3D model has loaded (or failed to)
  // the model has its own pit lane: none of the original one stays
  if (trackDef.v2) addScenery(scene, trackDef.v2, sceneryOf(scene, sceneBefore, world.sky)).then((r) => {
    sceneryRoot = r
    sceneryDone = true
    if (r && trackDef.v2.road && track.bridge?.table) snapHeights(r, trackDef.v2.road, track.bridge.table, (f) => { const p = pointAt(track, f); return { x: p.x, z: p.y } })
  })

  // the weather: rain, spray, a grey sky and a wet track
  const rainFx = createRain(scene)
  const sprayFx = createSpray(scene)
  const skyWeather = createSkyWeather({ scene, theme, sky: world.sky, fog, sun, hemi, asphalt: world.asphalt })
  let weatherFirst = true

  // the cars
  const carObjs = new Map()
  for (const c of cars) {
    const obj = makeCar({ color: c.color, color2: c.color2, number: carNumber(c.id), highlight: c.isPlayer })
    // a big flat dot above the car, only shown on the track map
    const dot = new THREE.Group()
    if (c.isPlayer) {
      const halo = new THREE.Mesh(new THREE.CircleGeometry(1.45, 24), new THREE.MeshBasicMaterial({ color: '#fde047', depthTest: false }))
      halo.renderOrder = 10
      dot.add(halo)
    }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: c.color, depthTest: false }))
    disc.renderOrder = 11
    disc.position.z = 0.01
    dot.add(disc)
    dot.rotation.x = -Math.PI / 2
    dot.position.y = 30
    dot.visible = false
    obj.add(dot)
    obj.userData.dot = dot
    obj.userData.speed = 0
    scene.add(obj)
    carObjs.set(c.id, obj)
  }
  // LOCAL TEST: a 3D model file (public/models/car.glb) for the cars close to the camera; without the file nothing changes
  for (const o of carObjs.values()) dressCar(o, o.userData.livery)

  // ---------- the racing line ----------
  // signed curvature (left turns positive), smoothed; the line swings to the outside before a corner,
  // clips the inside at the apex and runs out wide on the exit
  const NL = 1200
  const kAt = new Float64Array(NL)
  for (let i = 0; i < NL; i++) {
    const f = i / NL
    const a = pointAt(track, f - 15 / L)
    const b = pointAt(track, f + 15 / L)
    let d = Math.atan2(b.dy, b.dx) - Math.atan2(a.dy, a.dx)
    while (d > Math.PI) d -= 2 * Math.PI
    while (d < -Math.PI) d += 2 * Math.PI
    kAt[i] = d / 30
  }
  const smoothK = new Float64Array(NL)
  const win = Math.max(1, Math.round((35 / L) * NL))
  for (let i = 0; i < NL; i++) {
    let s = 0
    for (let k = -win; k <= win; k++) s += kAt[(i + k + NL) % NL]
    smoothK[i] = s / (2 * win + 1)
  }
  const rawLine = new Float64Array(NL)
  const reach = Math.max(1, Math.round((90 / L) * NL))
  for (let i = 0; i < NL; i++) {
    const v = 2 * smoothK[i] - smoothK[(i + reach) % NL] - smoothK[(i - reach + NL) % NL]
    rawLine[i] = Math.max(-(HALF - 1.6), Math.min(HALF - 1.6, v * 800))
  }
  // smooth it twice more (about 60 m either side), so the line flows rather than flicking across
  let lineOff = rawLine
  const w2 = Math.max(1, Math.round((60 / L) * NL))
  for (let pass = 0; pass < 2; pass++) {
    const out = new Float64Array(NL)
    for (let i = 0; i < NL; i++) {
      let s = 0
      for (let k = -w2; k <= w2; k++) s += lineOff[(i + k + NL) % NL]
      out[i] = s / (2 * w2 + 1)
    }
    lineOff = out
  }
  const ROAD_HALF = trackDef.roadHalf ?? HALF
  const RK = ROAD_HALF / HALF
  const racingLine = (d) => {
    const x = (((d % 1) + 1) % 1) * NL
    const i = Math.floor(x) % NL
    const t = x - Math.floor(x)
    return lineOff[i] * (1 - t) + lineOff[(i + 1) % NL] * t
  }

  // the rubbered-in racing line: a slightly darker band where the cars run
  {
    const geo = ribbon(track, 0, 1, (f) => racingLine(f) * RK + 1.4 * RK, (f) => racingLine(f) * RK - 1.4 * RK, { y: 0.036, samples: 2400 })
    const rubber = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.16, depthWrite: false }))
    rubber.renderOrder = 1
    scene.add(rubber)
  }

  // ---------- the pit stop ----------
  // drive down the lane at the speed limit, turn into the team's box, stop while the crew work, then go
  const LIMIT = PIT_LIMIT_MS // m/s, 80 km/h
  const pitPlans = new Map()
  const pitPlan = (c) => {
    const key = `${c.id}:${c.pitStart}`
    if (pitPlans.has(key)) return pitPlans.get(key)
    const crew = world.crews[c.teamId]
    const lane = pitD * L
    const box = (crew?.box.f ?? pitD / 2) * L
    const vIn = Math.min(60, speedAt(track, 0) * lapScale0)
    if (c.garageStart) {
      // practice: waiting in the box (or in the garage, for the team-mate), then out down the lane
      const knots = [
        [box, 0],
        [box + 12, LIMIT * 0.8],
        [Math.max(box + 20, lane - 90), LIMIT],
        [lane, Math.min(60, speedAt(track, pitD) * lapScale0)],
      ]
      const segs = []
      let tN = 0
      for (let k = 0; k < knots.length - 1; k++) {
        const [s0, v0] = knots[k]
        const [s1, v1] = knots[k + 1]
        const dt = (2 * Math.max(0.5, s1 - s0)) / Math.max(1, v0 + v1)
        segs.push({ s0, s1, v0, v1, dt })
        tN += dt
      }
      const stationary = c.pitStationary ?? 5
      const plan = { segs, scale: Math.max(1, Math.max(4, c.pitTotal - stationary) / tN), stationary, box, lane, crew, startStop: true, garageMate: (c.number ?? 0) === 1 }
      pitPlans.set(key, plan)
      return plan
    }
    // knots along the lane: [metres, speed]
    const knots = [
      [0, vIn],
      [Math.min(90, box * 0.4), LIMIT],
      [box - 14, LIMIT],
      [box, 0],
      [box + 12, LIMIT * 0.8],
      [Math.max(box + 20, lane - 90), LIMIT],
      [lane, Math.min(60, speedAt(track, pitD) * lapScale0)],
    ]
    // time for each stretch (speed changes evenly), then everything scaled so the drive fits the sim's pit time
    const segs = []
    let tNominal = 0
    for (let k = 0; k < knots.length - 1; k++) {
      const [s0, v0] = knots[k]
      const [s1, v1] = knots[k + 1]
      const dt = (2 * Math.max(0.5, s1 - s0)) / Math.max(1, v0 + v1)
      segs.push({ s0, s1, v0, v1, dt, stopAfter: k === 2 })
      tNominal += dt
    }
    const stationary = Math.max(1.5, c.pitStationary ?? 2.5)
    const drive = Math.max(4, c.pitTotal - stationary)
    const plan = { segs, scale: Math.max(1, drive / tNominal), stationary, box, lane, crew } // never faster than the limit
    pitPlans.set(key, plan)
    if (pitPlans.size > 60) pitPlans.delete(pitPlans.keys().next().value)
    return plan
  }
  // where along the lane (metres) after `e` seconds in the pits, and the stage
  const pitAt = (plan, e) => {
    let t = e
    if (plan.startStop) {
      if (t <= plan.stationary) return { s: plan.box, stage: 'stop', stopT: t, waiting: true }
      t -= plan.stationary
    }
    for (const sg of plan.segs) {
      const dur = sg.dt * plan.scale
      if (t <= dur) {
        const u = t / dur
        // distance with an even change of speed across the stretch
        const frac = (sg.v0 * u + 0.5 * (sg.v1 - sg.v0) * u * u) / ((sg.v0 + sg.v1) / 2 || 1)
        return { s: sg.s0 + (sg.s1 - sg.s0) * Math.min(1, frac), stage: sg.s1 <= plan.box ? 'in' : 'out' }
      }
      t -= dur
      if (sg.stopAfter) {
        if (t <= plan.stationary) return { s: plan.box, stage: 'stop', stopT: t }
        t -= plan.stationary
      }
    }
    return { s: plan.lane, stage: 'out' }
  }
  const boxOff = world.boxOff
  // sideways position in the pits: the fast lane, swinging into the box around the stop
  const pitSide = (plan, s) => {
    const d = s / L
    const laneOff = pitOff(d)
    const toBox = Math.abs(s - plan.box)
    const w = toBox > 26 ? 0 : 1 - toBox / 26
    const e = w * w * (3 - 2 * w)
    return laneOff + (boxOff - laneOff) * e
  }
  const lapScale0 = 1 // the pit lane plan only needs rough entry/exit speeds

  // where a car is drawn: on the racing line (moved over when side by side), or in the pit lane
  const carPose = (c, obj) => {
    if (c.pitTimer > 0) {
      const plan = pitPlan(c)
      const e = c.pitTotal - c.pitTimer
      const at = pitAt(plan, e)
      const d = at.s / L
      const p = pointAt(track, d)
      // leave the racing line smoothly: blend from where the car was on the track into the pit lane
      if (obj && obj.userData.pitKey !== plan) {
        obj.userData.pitKey = plan
        obj.userData.pitFrom = obj.userData.off ?? 0
      }
      // practice: the team-mate waits inside the garage, then rolls out to the box line
      const garageOff = boxOff + Math.sign(boxOff) * 6.5
      const from = plan.startStop ? (plan.garageMate ? garageOff : pitSide(plan, plan.box)) : obj?.userData.pitFrom ?? pitSide(plan, 0)
      const blend = (s) => {
        const w = plan.startStop ? Math.min(1, Math.max(0, s - plan.box) / 16) : Math.min(1, s / 70)
        return w * w * (3 - 2 * w)
      }
      const sideAt = (s) => from + (pitSide(plan, s) - from) * blend(s)
      const off = sideAt(at.s)
      if (obj) obj.userData.off = off // so the car slides back onto its line when it rejoins
      // heading from a point just ahead, so the car turns into and out of its box
      const ahead = pitAt(plan, e + 0.25)
      const p2 = pointAt(track, ahead.s / L)
      const off2 = sideAt(ahead.s)
      const x = p.x + p.nx * off
      const z = p.y + p.ny * off
      let hx = p2.x + p2.nx * off2 - x
      let hz = p2.y + p2.ny * off2 - z
      const hl = Math.hypot(hx, hz)
      if (hl < 0.05) {
        hx = p.dx
        hz = p.dy
      } else {
        hx /= hl
        hz /= hl
      }
      // still waiting: point straight down the pit lane
      if (at.waiting) {
        hx = p.dx
        hz = p.dy
      }
      return { x, z, dx: hx, dy: hz, d, pit: true, stage: at.stage, stopT: at.stopT, plan }
    }
    const d = distanceAt(track, c.progress)
    const p = pointAt(track, d)
    // on the grid, cars are staggered left/right
    const grid = c.progress < 0.02 ? (c.grid % 2 ? 1 : -1) * 2.6 * Math.max(0, 1 - Math.max(0, c.progress) * 50) : 0
    const lineW = c.progress < 0.02 ? Math.max(0, Math.min(1, c.progress * 50)) : 1
    // each driver's own little variation on the line, a weave when looking for a way past, and the side-by-side moves
    const own = Math.sin(d * 37 + (c.grid ?? 0) * 1.7) * 0.6 * lineW
    // the weave: only when right behind someone, and only on the straights (each car at its own rhythm)
    const straight = Math.max(0, 1 - Math.abs(smoothK[Math.floor(d * NL) % NL]) * 250)
    const weave = c.chasing && !c.move && c.lap > 0 ? Math.sin(clock * 0.9 + (c.grid ?? 0) * 2.3) * 0.7 * straight : 0
    // drivers don't all take the same line: some use more of the track, some less
    const style = 0.82 + ((((c.grid ?? 1) * 37) % 10) / 10) * 0.32
    let want = (racingLine(d) * lineW * style + own + weave + (c.off ?? c.lane * 3.4) + grid) * RK
    // in the pit entry or exit lane, alongside the track
    const inLane = c.entering || c.merging
    if (inLane) want = inside * LANE_IN
    // the car can only move across as fast as it can steer: a little sideways for every metre it travels
    const STEER = 0.075 // metres sideways per metre forwards (about 4 degrees)
    let off = want
    let travel = 0
    if (obj) {
      const prevD = obj.userData.d ?? d
      travel = Math.max(0, Math.min(60, ((((d - prevD) % 1) + 1.5) % 1 - 0.5) * L))
      obj.userData.d = d
      const cur = obj.userData.off ?? want
      const step = travel * STEER + dtNow * 0.05
      off = cur + Math.max(-step, Math.min(step, want - cur))
      const edge = inLane || Math.abs(cur) > ROAD_HALF - 1.1 ? LANE_IN + 0.5 : ROAD_HALF - 1.1
      off = Math.max(-edge, Math.min(edge, off))
      obj.userData.off = off
    }
    // which way the car points: along the track, plus how fast it's moving across (from the line and from steering)
    const LOOK = 5
    const lineAhead = racingLine(d + LOOK / L) * lineW - racingLine(d) * lineW
    const steerAhead = Math.max(-LOOK * STEER, Math.min(LOOK * STEER, want - off))
    const side = lineAhead + steerAhead
    let dx = p.dx * LOOK + p.nx * side
    let dy = p.dy * LOOK + p.ny * side
    const len = Math.hypot(dx, dy) || 1
    dx /= len
    dy /= len
    return { x: p.x + p.nx * off, z: p.y + p.ny * off, dx, dy, d, pit: false }
  }
  let dtNow = 0.016

  // ---------- the track map overlay ----------
  const xs = track.pts.map((p) => p[0])
  const ys = track.pts.map((p) => p[1])
  const mapBox = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...ys), maxZ: Math.max(...ys) }
  const mapSpan = Math.max(mapBox.maxX - mapBox.minX, mapBox.maxZ - mapBox.minZ)
  const mapLayer = new THREE.Group()
  const mapW = mapSpan / 80
  const edge = new THREE.Mesh(ribbon(track, 0, 1, mapW * 0.75, -mapW * 0.75, { y: 20, samples: 2400 }), new THREE.MeshBasicMaterial({ color: '#e5e7eb', depthTest: false, fog: false }))
  const road = new THREE.Mesh(ribbon(track, 0, 1, mapW / 2, -mapW / 2, { y: 20.5, samples: 2400 }), new THREE.MeshBasicMaterial({ color: '#1f2430', depthTest: false, fog: false }))
  const startP = pointAt(track, 0)
  const start = new THREE.Mesh(new THREE.PlaneGeometry(mapW * 0.5, mapW * 1.7), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, fog: false }))
  start.rotation.set(-Math.PI / 2, 0, -Math.atan2(startP.dy, startP.dx))
  start.position.set(startP.x, 21, startP.y)
  edge.renderOrder = 5
  road.renderOrder = 6
  start.renderOrder = 7
  mapLayer.add(edge, road, start)
  // official circuits get what the F1 map has: the sector colours down the road, the numbered turns, the DRS activation
  // zones (green strips) with their detection points, and the speed trap
  const info = track.info
  if (info) {
    const flat = (color) => new THREE.MeshBasicMaterial({ color, depthTest: false, fog: false, side: THREE.DoubleSide })
    const add = (mesh, order) => {
      mesh.renderOrder = order
      mapLayer.add(mesh)
    }
    const cuts = [0, ...info.sectorsAt, 1]
    ;['#ef4444', '#38bdf8', '#facc15'].forEach((col, i) => add(new THREE.Mesh(ribbon(track, cuts[i], cuts[i + 1], mapW * 0.22, -mapW * 0.22, { y: 20.8, samples: 2400 }), flat(col)), 7))
    for (const z of info.drs?.zones ?? []) {
      const to = z.to < z.from ? z.to + 1 : z.to
      add(new THREE.Mesh(ribbon(track, z.from, to, mapW * 0.9, mapW * 1.9, { y: 20.85, samples: 2400 }), flat('#0b0d12')), 7)
      add(new THREE.Mesh(ribbon(track, z.from, to, mapW * 1.05, mapW * 1.75, { y: 20.9, samples: 2400 }), flat('#4ade80')), 8)
    }
    const dot = (f, color, r) => {
      const p = pointAt(track, f)
      const m = new THREE.Mesh(new THREE.CircleGeometry(mapW * r, 24), flat(color))
      m.rotation.x = -Math.PI / 2
      m.position.set(p.x, 21.2, p.y)
      add(m, 9)
    }
    for (const d of info.drs?.detections ?? []) dot(d.at, '#4ade80', 1.3)
    dot(info.speedTrap.at, '#e879f9', 1.3)
    // turn numbers, written flat on the map, on the outside of the circuit
    for (const t of info.turns) {
      const cv = document.createElement('canvas')
      cv.width = cv.height = 64
      const g2 = cv.getContext('2d')
      g2.font = '800 40px sans-serif'
      g2.textAlign = 'center'
      g2.textBaseline = 'middle'
      g2.lineWidth = 6
      g2.strokeStyle = '#0b0d12'
      g2.fillStyle = '#ffffff'
      g2.strokeText(String(t.n), 32, 34)
      g2.fillText(String(t.n), 32, 34)
      const tex = new THREE.CanvasTexture(cv)
      const p = pointAt(track, t.at)
      const len = Math.hypot(p.x, p.y) || 1
      const m = new THREE.Mesh(new THREE.PlaneGeometry(mapW * 3, mapW * 3), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, fog: false }))
      m.rotation.x = -Math.PI / 2
      m.position.set(p.x + (p.x / len) * mapW * 3.2, 21.4, p.y + (p.y / len) * mapW * 3.2)
      add(m, 10)
    }
  }
  mapLayer.visible = false
  scene.add(mapLayer)

  // ---------- cameras ----------
  const cam = { mode: 'tv', target: null, tvAt: null, smoothPos: new THREE.Vector3(), smoothLook: new THREE.Vector3(), first: true, shake: 0, free: { x: 0, y: 3, z: 0, yaw: 0, pitch: 0, fov: 70 }, hideCars: false, mapZoom: 1, mapX: 0, mapZ: 0, mapFollow: false }
  let viewW = 1600
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z)
  const setFov = (fov, near = 0.5) => {
    if (camera.fov !== fov || camera.near !== near) {
      camera.fov = fov
      camera.near = near
      camera.updateProjectionMatrix()
    }
  }
  const onDown = (e) => {
    if (cam.mode === 'map') mapInput.drag = { x: e.clientX, y: e.clientY }
  }
  const onMove = (e) => {
    const d = mapInput.drag
    if (!d || cam.mode !== 'map') return
    const rect = canvas.getBoundingClientRect()
    const t = Math.tan((45 / 2) * (Math.PI / 180))
    const w = mapBox.maxX - mapBox.minX
    const h = mapBox.maxZ - mapBox.minZ
    const height = Math.max(h / 2 / t, w / 2 / t / camera.aspect) * 1.32 * cam.mapZoom
    const perPx = (2 * height * t * camera.aspect) / Math.max(1, rect.width) // metres on the ground for each pixel
    cam.mapX -= (e.clientX - d.x) * perPx
    cam.mapZ -= (e.clientY - d.y) * perPx
    mapInput.drag = { x: e.clientX, y: e.clientY }
  }
  const onUp = () => (mapInput.drag = null)
  const onWheel = (e) => {
    if (cam.mode !== 'map') return
    e.preventDefault()
    cam.mapZoom = Math.max(0.08, Math.min(1.6, cam.mapZoom * Math.exp(e.deltaY * 0.0012)))
  }
  const onDouble = () => {
    if (cam.mode === 'map') (cam.mapX = cam.mapZ = 0), (cam.mapZoom = cam.mapFollow ? 0.3 : 1)
  }
  canvas.addEventListener('pointerdown', onDown)
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  canvas.addEventListener('wheel', onWheel, { passive: false })
  canvas.addEventListener('dblclick', onDouble)
  function updateCamera(race, dt, time) {
    const target = race.cars.find((c) => c.id === cam.target) ?? race.cars[0]
    const obj = carObjs.get(target.id)
    const pos = obj.position
    const speed = obj.userData.speed // m/s
    let want
    let look = pos.clone()
    let snap = false // cockpit cameras follow the car exactly
    const pose = carPose(target)
    if (cam.mode === 'free') {
      // the track explorer's free camera: where it is and which way it looks are set from outside (cam.free)
      const f = cam.free
      setFov(f.fov, 0.1)
      want = v3(f.x, f.y, f.z)
      look = v3(f.x + Math.cos(f.yaw) * Math.cos(f.pitch), f.y + Math.sin(f.pitch), f.z + Math.sin(f.yaw) * Math.cos(f.pitch))
      snap = true
    } else if (cam.mode === 'map') {
      // straight down over the middle of the circuit, high enough to fit it all on screen
      setFov(45)
      const w = mapBox.maxX - mapBox.minX
      const h = mapBox.maxZ - mapBox.minZ
      const tanHalf = Math.tan((45 / 2) * (Math.PI / 180))
      const height = Math.max(h / 2 / tanHalf, w / 2 / tanHalf / camera.aspect) * 1.32 * cam.mapZoom // (the wheel zooms)
      const visibleW = 2 * height * tanHalf * camera.aspect
      // the middle of the map, or the car when following; dragging moves it from there
      const midX = cam.mapFollow ? pos.x : (mapBox.minX + mapBox.maxX) / 2
      const midZ = cam.mapFollow ? pos.z : (mapBox.minZ + mapBox.maxZ) / 2
      const cx = midX - (cam.mapFollow ? 0 : (125 / Math.max(800, viewW)) * visibleW) + cam.mapX
      const cz = midZ + (cam.mapFollow ? 0 : height * 0.07) + cam.mapZ
      want = v3(cx, height, cz + height * 0.12)
      look = v3(cx, 0, cz)
    } else if (cam.mode === 'heli') {
      setFov(40)
      // the helicopter keeps the car exactly in the middle, but swings round behind it slowly through corners
      // (following the car's heading directly made it jerk on every turn)
      const tgt = Math.atan2(pose.dy, pose.dx)
      if (cam.heliYaw === undefined || cam.first) cam.heliYaw = tgt
      let dYaw = tgt - cam.heliYaw
      while (dYaw > Math.PI) dYaw -= 2 * Math.PI
      while (dYaw < -Math.PI) dYaw += 2 * Math.PI
      cam.heliYaw += dYaw * (1 - Math.pow(0.35, dt))
      const hx = Math.cos(cam.heliYaw)
      const hz = Math.sin(cam.heliYaw)
      want = v3(pos.x - hx * 45 + hz * 30, 70, pos.z - hz * 45 - hx * 30)
      snap = true // position and aim stay locked to the car at any playback speed
    } else if (cam.mode === 'chase') {
      setFov(62, 0.2)
      // fixed to the car (smoothing would leave it behind at high playback speeds), following the car's own heading
      obj.updateMatrixWorld()
      const back = 6.2 + speed * 0.012
      want = obj.localToWorld(v3(-back, 2.1, 0))
      look = obj.localToWorld(v3(18, 0.9, 0))
      snap = true
    } else if (IN_CAR[cam.mode]) {
      obj.updateMatrixWorld()
      if (cam.mode === 'cockpit') {
        // the driver's own eyes: inside the helmet, looking down the nose of the car (the same point as the garage's driver's-eyes view)
        const t = carModel()
        const eye = t ? eyeOf(t.wheelAt) : { x: 0.3, y: 0.8 }
        setFov(78, 0.02)
        want = obj.localToWorld(v3(eye.x, eye.y, 0))
        look = obj.localToWorld(v3(eye.x + 30, eye.y - 1.5, 0))
      } else if (cam.mode === 'onboard') {
        // the classic TV onboard: the camera on top of the car, just behind the driver's helmet, looking over the halo and the nose
        setFov(58, 0.02)
        want = obj.localToWorld(v3(-0.12, 1.2, 0))
        look = obj.localToWorld(v3(16, 0.42, 0))

      } else {
        // looking backwards from the top of the engine cover: see who's chasing
        setFov(62, 0.02)
        want = obj.localToWorld(v3(-0.55, 1.18, 0))
        look = obj.localToWorld(v3(-30, 0.5, 0))
      }
      snap = true
    } else if (pose.pit && pose.plan?.crew) {
      // TV in the pits: a camera on the pit wall, looking across at the team's box
      const b = pose.plan.crew.box
      const side = boxOff > 0 ? 1 : -1
      const off = boxOff - side * 13
      setFov(40)
      want = v3(b.x - b.nx * (boxOff - off) + b.dx * 10, 4.5, b.z - b.ny * (boxOff - off) + b.dy * 10)
      look = pos.clone()
      look.y = -2.2 // aim low, so the car and crew sit above the pit wall cards
      cam.tvAt = null
    } else {
      // TV: a camera on a stand by the track ahead of the car; when the car has gone past it, cut to the next one
      const f = pose.d
      const ahead = ((f - (cam.tvAt ?? 0) + 1) % 1)
      const passed = cam.tvAt === null || (ahead < 0.5 && ahead > 30 / L)
      if (passed || cam.tvTarget !== target.id) {
        cam.tvAt = (f + (220 + Math.random() * 120) / L) % 1
        cam.tvTarget = target.id
        const p = pointAt(track, cam.tvAt)
        let side = Math.random() < 0.5 ? 1 : -1
        // along the pits, never on the pit side (the camera would be inside the garages)
        const nearPits = cam.tvAt > 1 - 0.03 || cam.tvAt < pitD + 0.03
        if (nearPits) side = -inside
        // permanent circuits: on a stand behind the wall; street circuits: on the kerbside between the wall and the buildings
        const off = theme.street ? world.wallOff + 2.5 : world.wallOff + 6
        let x = p.x + p.nx * side * off
        let z = p.y + p.ny * side * off
        if (!nearPits && index.dist(x, z, cam.tvAt, 120) < off - 2) {
          side = -side
          x = p.x + p.nx * side * off
          z = p.y + p.ny * side * off
        }
        cam.tvPos = v3(x, theme.street ? 7 + Math.random() * 5 : 6 + Math.random() * 8, z)
        cam.first = true
      }
      want = cam.tvPos
      look = pos.clone()
      look.y = 0.8
      const dist = want.distanceTo(look)
      setFov(Math.max(6, Math.min(50, 1100 / Math.max(22, dist))))
    }
    const pitCam = cam.mode === 'tv' && pose.pit
    if (pitCam !== cam.wasPit) {
      cam.wasPit = pitCam
      cam.first = true
    }
    const k = cam.first || snap ? 1 : 1 - Math.pow(cam.mode === 'tv' ? 0.0001 : 0.002, dt)
    cam.smoothPos.lerp(want, k)
    cam.smoothLook.lerp(look, cam.mode === 'tv' ? 1 - Math.pow(0.0005, dt) : k)
    if (cam.first) {
      cam.smoothPos.copy(want)
      cam.smoothLook.copy(look)
      cam.first = false
    }
    camera.position.copy(cam.smoothPos)
    // a little shake at speed (more over the kerbs), on the cameras fixed to the car
    if (cam.mode === 'chase' || IN_CAR[cam.mode]) {
      // road buzz (fast and small) plus the car moving on its suspension (slower)
      // (inside the car the dashboard is close to the lens, so even a centimetre of buzz looks like the whole car shaking: far less there)
      const amt = (speed / 90) ** 2 * (cam.mode === 'chase' ? 0.03 : 0.0025)
      camera.position.y += Math.sin(time * 47) * amt + Math.sin(time * 83) * amt * 0.6 + Math.sin(time * 7.3) * amt * 0.8
      camera.position.x += Math.sin(time * 61) * amt * 0.5
    }
    camera.lookAt(cam.smoothLook)
    if (IN_CAR[cam.mode]) {
      // lean with the car through the corners and dip under braking, like a real onboard
      const dAhead = pose.d + 25 / L
      const p1 = pointAt(track, pose.d)
      const p2 = pointAt(track, dAhead)
      let turn = Math.atan2(p2.dy, p2.dx) - Math.atan2(p1.dy, p1.dx)
      while (turn > Math.PI) turn -= 2 * Math.PI
      while (turn < -Math.PI) turn += 2 * Math.PI
      cam.roll = (cam.roll ?? 0) * 0.9 + Math.max(-0.05, Math.min(0.05, turn * 0.25 * (speed / 60))) * 0.1
      camera.rotateZ(cam.mode === 'rear' ? -cam.roll : cam.roll)
    }
    const onMap = cam.mode === 'map'
    scene.fog = onMap ? null : fog
    mapLayer.visible = onMap
    const dotScale = mapSpan / 110
    const inCar = !!IN_CAR[cam.mode]
    for (const [id, o] of carObjs) {
      o.userData.dot.visible = onMap && !race.cars.find((c) => c.id === id)?.dnf
      o.userData.dot.scale.setScalar(dotScale)
      // a car right in front of the lens (not the one we follow) would fill the screen: hide it
      o.visible = !cam.hideCars && (onMap || id === target.id || o.position.distanceTo(camera.position) > (inCar ? 2.5 : 6)) // (your own car always shows; other cars right in front of the lens are hidden)
      // the 3D model file (if loaded) replaces the code-built car everywhere except the track map
      o.userData.setNear?.(!onMap)
      o.userData.setDriver?.(true, cam.mode === 'cockpit' && id === target.id)
      // the marker ring under your cars: useful from a distance, in the way close up
      if (o.userData.ring) o.userData.ring.visible = !(id === target.id && (cam.mode === 'chase' || inCar))
    }
    // keep the sun's shadows around the action
    const focus = onMap ? v3((mapBox.minX + mapBox.maxX) / 2, 0, (mapBox.minZ + mapBox.maxZ) / 2) : pos
    sun.position.set(focus.x + 300, 600, focus.z + 200)
    sun.target.position.copy(focus)
    const span = onMap ? mapSpan * 0.7 : cam.mode === 'heli' ? 250 : cam.mode === 'tv' ? 140 : 70
    if (sc.right !== span) {
      sc.left = sc.bottom = -span
      sc.right = sc.top = span
      sc.updateProjectionMatrix()
    }
  }

  // this race's cars against the top-series profile (a slower series has a longer base lap)
  const lapScale = (race) => track.profile.total / race.baseLap
  let clock = 0
  function update(race, dt) {
    clock += dt
    dtNow = dt
    // the safety car: drives out in front of the leader while the safety car is out, and pulls away when it's over
    {
      const SC_GAP = 58 // metres in front of the leader
      if (race.sc) {
        if (!sc3.on) {
          sc3.on = true
          sc3.lead = SC_GAP + 220 // it joins from the front and waits for the field to close up
        }
        sc3.lead += (SC_GAP - sc3.lead) * Math.min(1, dt * 1.2)
      } else if (sc3.on) {
        sc3.lead += dt * 30 // "safety car in": it speeds off, and goes into the pits
        if (sc3.lead > SC_GAP + 700) sc3.on = false
      }
      safety.visible = sc3.on && !race.done
      if (safety.visible) {
        const leader = race.cars.find((c) => c.id === race.order?.find((id) => { const x = race.cars.find((k) => k.id === id); return x && !x.dnf && !x.finished })) ?? race.cars[0]
        const f = distanceAt(track, ((leader.progress % 1) + 1) % 1) + sc3.lead / L
        const p = pointAt(track, ((f % 1) + 1) % 1)
        safety.position.set(p.x, 0.03 + bridgeHeight(track.bridge, ((f % 1) + 1) % 1), p.y)
        safety.rotation.y = -Math.atan2(p.dy, p.dx)
        safety.userData.blink(clock)
      }
    }
    const wx = skyWeather(race.rain ?? 0, race.wet ?? 0, dt, weatherFirst)
    weatherFirst = false
    rainFx.update(camera, wx.rain, dt, cam.mode === 'map')
    sprayFx.update(
      race.cars.filter((c) => !c.dnf).map((c) => ({ id: c.id, obj: carObjs.get(c.id), speed: carObjs.get(c.id)?.userData.speed ?? 0, visible: c.pitTimer <= 0 })).filter((x) => x.obj),
      cam.mode === 'map' ? 0 : wx.wet,
      dt,
    )
    const stopped = {} // team id -> the car of theirs sitting in the box (and for how long)
    for (const c of race.cars) {
      const obj = carObjs.get(c.id)
      if (!obj) continue
      obj.userData.setTyre(c.tyre)
      if (c.dnf) {
        // a car that's out: a crash slides off into the run-off and spins, a breakdown coasts to the side of the track
        const u = obj.userData
        if (!u.retire) {
          const d0 = u.d ?? distanceAt(track, c.progress)
          const crash = c.dnf === 'Crash' || c.dnf === 'Collision'
          const ahead = (crash ? 70 : 140) / L
          const p = pointAt(track, d0 + ahead)
          // off on the outside of the corner (where cars go when they lose it)
          const k = smoothK[Math.floor((((d0 + ahead) % 1) + 1) % 1 * NL) % NL]
          const side = Math.abs(k) > 0.002 ? -Math.sign(k) : (u.off ?? 0) >= 0 ? 1 : -1
          const off = side * (crash ? HALF + 11 : HALF + 4.5)
          u.retire = {
            from: obj.position.clone(),
            fromYaw: obj.rotation.y,
            to: new THREE.Vector3(p.x + p.nx * off, 0.03, p.y + p.ny * off),
            toYaw: -Math.atan2(p.dy, p.dx) + side * (crash ? 2.2 : 0.35),
            t: 0,
            dur: crash ? 2.2 : 5,
            crash,
          }
          u.speed = 0
        }
        const r = u.retire
        if (r.t < r.dur) {
          r.t = Math.min(r.dur, r.t + dt)
          const x = r.t / r.dur
          const e = 1 - (1 - x) * (1 - x) // fast at first, then slowing to a stop
          obj.position.lerpVectors(r.from, r.to, e)
          obj.rotation.y = r.fromYaw + (r.toYaw - r.fromYaw) * (r.crash ? 1 - (1 - x) ** 3 : e)
          const moved = (1 - x) * dt * (r.crash ? 30 : 15)
          for (const w of u.wheels) w.rotation.z -= moved / 0.34
        }
        continue
      }
      const pose = carPose(c, obj)
      const before = obj.position.clone()
      // on the jacks while the crew change the tyres
      const lift = pose.stage === 'stop' && !pose.plan.startStop && pose.stopT > 0.25 && pose.stopT < pose.plan.stationary - 0.25 ? 0.09 : 0
      obj.position.set(pose.x, 0.03 + lift + (pose.pit && !track.bridge?.table ? 0 : bridgeHeight(track.bridge, pose.d)), pose.z) // the asphalt is 3 cm above the ground (and on a bridge, up on it)
      if (!pose.plan?.startStop && (pose.stage === 'stop' || (pose.pit && pose.plan && Math.abs(pose.d * L - pose.plan.box) < 30))) stopped[c.teamId] = { car: c, obj, pose }
      const yaw = -Math.atan2(pose.dy, pose.dx)
      obj.userData.roadSlope = roadSlope(track.bridge, pose.d, L)
      // track limits: how many of the four tyres are on the model's tarmac (circuits made from a model only)
      const onRoad = sceneryRoot?.userData.onRoad
      if (onRoad && !pose.pit) {
        const fx = Math.cos(yaw), fz = -Math.sin(yaw), sx = Math.sin(yaw), sz = Math.cos(yaw)
        let off = 0
        for (const [a, s] of [[1.75, 0.85], [1.75, -0.85], [-1.75, 0.85], [-1.75, -0.85]]) if (!onRoad(pose.x + fx * a + sx * s, obj.position.y, pose.z + fz * a + sz * s)) off++
        obj.userData.wheelsOff = off
      } else obj.userData.wheelsOff = 0
      let d = yaw - obj.rotation.y
      while (d > Math.PI) d -= 2 * Math.PI
      while (d < -Math.PI) d += 2 * Math.PI
      obj.rotation.y += d * Math.min(1, dt * 9)
      // how fast it's really going (for the wheels, the camera shake and the speed read-out)
      // the wheels turn with the distance covered on screen
      const moved = Math.min(40, before.distanceTo(obj.position))
      for (const w of obj.userData.wheels) w.rotation.z -= moved / 0.34
      // the speed the car is doing in the race (whatever the playback speed): from the circuit's speed profile
      const still = moved < 1e-5
      const entryU = c.entering ? Math.max(0, Math.min(1, (pose.d - (1 - 330 / L)) / (330 / L))) : 0
      const simV = still ? 0 : pose.pit ? PIT_LIMIT_MS : speedAt(track, pose.d) * lapScale(race) * (race.sc ? 0.62 : 1) * (c.lap === 0 ? Math.min(1, 0.25 + Math.max(0, c.progress) * 40) : 1) * (1 - 0.45 * entryU)
      const prevSpeed = obj.userData.speed
      obj.userData.speed = obj.userData.speed * 0.85 + simV * 0.15
      // the 3D model file (if on this car) comes alive: the front wheels steer into the corners, the body leans in them and dives
      // under braking / squats under power. The road ahead gives the steering; speed and the change of speed give the rest.
      const um = obj.userData
      if (um.model) {
        const ahead = 14
        const pa = pointAt(track, pose.d + ahead / L)
        let dpsi = Math.atan2(pa.dy, pa.dx) - Math.atan2(pose.dy, pose.dx)
        while (dpsi > Math.PI) dpsi -= 2 * Math.PI
        while (dpsi < -Math.PI) dpsi += 2 * Math.PI
        // the curvature, positive for a left turn (rad per metre), eased so the road's small wobbles do not shake the steering or the body
        um.leftA = (um.leftA ?? 0) + (-dpsi / ahead - (um.leftA ?? 0)) * Math.min(1, dt * 5)
        const left = Math.abs(um.leftA) < 0.0006 ? 0 : um.leftA - Math.sign(um.leftA) * 0.0006 // nothing on a straight
        const clamp = (v, m) => Math.max(-m, Math.min(m, v))
        // ---- the steering: what a driver's hands do
        // The front wheels need the angle that follows the corner they are in (Ackermann: atan(wheelbase x curvature)); the steering
        // wheel turns RATIO times that, up to its lock (about 135 degrees each way). Hands are not instant: the wheel is a damped spring
        // that chases the wanted angle, and it can only be turned so fast (about 5 rad/s, like a quick driver), so it sweeps into a
        // corner, holds, and unwinds on the exit without twitching. On a straight it sits dead centre.
        const RATIO = 10
        const LOCK = 2.35 // the wheel's travel each way, radians
        const wanted = clamp(Math.atan(3.55 * left) * RATIO, LOCK)
        const sw = (um.sw ??= { a: 0, v: 0 })
        const OMEGA = 15 // how quickly the hands follow (rad/s): about 0.07 s to react
        const MAXRATE = 5 // the fastest the wheel is turned (rad/s)
        const steps = Math.min(24, Math.max(1, Math.ceil(dt / 0.008)))
        const h = dt / steps
        for (let i = 0; i < steps; i++) {
          const acc = OMEGA * OMEGA * (wanted - sw.a) - 2 * OMEGA * sw.v
          sw.v = clamp(sw.v + acc * h, MAXRATE)
          sw.a = clamp(sw.a + sw.v * h, LOCK)
        }
        um.steerA = sw.a / RATIO // the front wheels' real angle follows the steering wheel
        steerFront(um.steers, um.steerA)
        um.turnWheel?.(sw.a)
        const v = um.speed
        um.rollA = (um.rollA ?? 0) + (clamp(v * v * left * 0.0011, 0.05) - (um.rollA ?? 0)) * Math.min(1, dt * 5)
        um.pitchA = (um.pitchA ?? 0) + (clamp(((um.speed - prevSpeed) / Math.max(dt, 1e-3)) * 0.0007, 0.03) - (um.pitchA ?? 0)) * Math.min(1, dt * 5)
        um.model.rotation.x = um.rollA
        um.model.rotation.z = um.pitchA + (um.roadSlope ?? 0) // the hill is added at once, not smoothed: a smoothed slope lags behind the road and a wheel would dip into it
      }
    }
    // pit crews: they run out to the box when their car comes in, and back to the garage when it leaves
    for (const [teamId, crew] of Object.entries(world.crews)) {
      const st = stopped[teamId]
      const b = crew.box
      const yaw = -Math.atan2(b.dy, b.dx)
      crew.members.forEach((m, i) => {
        let target = crew.idle[i]
        let face = null
        if (st) {
          // four wheels (gun + tyre off + tyre on), front and rear jacks, the release man
          const spots = [
            [1.95, 1.55], [1.95, -1.55], [-1.6, 1.55], [-1.6, -1.55],
            [2.4, 1.2], [2.4, -1.2], [-2.05, 1.2], [-2.05, -1.2],
            [3.9, 0], [-3.3, 0],
          ]
          const [lx, lz] = spots[i % spots.length]
          // local car frame: x along the lane, z sideways (the car's left is the track normal)
          target = new THREE.Vector3(b.x + b.dx * lx + b.nx * lz, 0, b.z + b.dy * lx + b.ny * lz)
          face = Math.atan2(b.x + b.dx * lx * 0.2 - target.x, b.z + b.dy * lx * 0.2 - target.z)
        }
        m.position.lerp(target, Math.min(1, dt * (st ? 9 : 3)))
        m.rotation.y = face ?? yaw + Math.PI / 2
        // a little bob while they work
        m.position.y = st && st.pose.stage === 'stop' ? Math.abs(Math.sin(clock * 12 + i)) * 0.05 : 0
      })
    }
    updateCamera(race, dt, clock)
    mirrorViews(race)
    renderer.render(scene, camera)
  }

  // the mirrors: from each mirror, a small picture of the road behind is drawn into its glass (one mirror each frame, only while the
  // camera is in the car; the shadows are kept from the main picture)
  const mirrorCam = new THREE.PerspectiveCamera(32, 2, 0.4, 600)
  let mirrorTurn = 0
  function mirrorViews(race) {
    if (cam.mode !== 'cockpit' && cam.mode !== 'onboard') return
    const obj = carObjs.get((race.cars.find((c) => c.id === cam.target) ?? race.cars[0]).id)
    const list = obj?.userData.mirrors
    if (!list || !obj.visible || !obj.userData.model?.visible) return
    const m = list[mirrorTurn++ % list.length]
    if (!m.rt) {
      m.rt = new THREE.WebGLRenderTarget(256, 128)
      m.mat.map = m.rt.texture
      m.mat.color.set('#ffffff')
      m.mat.needsUpdate = true
    }
    obj.updateMatrixWorld(true)
    mirrorCam.position.copy(obj.localToWorld(m.at.clone().add(new THREE.Vector3(-0.1, 0, 0))))
    mirrorCam.lookAt(obj.localToWorld(m.at.clone().add(new THREE.Vector3(-30, 0.4, m.side * 5)))) // back and a little outward
    mirrorCam.updateMatrixWorld(true)
    const hid = list.map((q) => q.mesh)
    for (const q of hid) q.visible = false // not the glass itself
    const sh = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(m.rt)
    renderer.render(scene, mirrorCam)
    renderer.setRenderTarget(null)
    renderer.shadowMap.autoUpdate = sh
    for (const q of hid) q.visible = true
  }

  function resize(w, h) {
    viewW = w
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }

  function dispose() {
    canvas.removeEventListener('pointerdown', onDown)
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    canvas.removeEventListener('wheel', onWheel)
    canvas.removeEventListener('dblclick', onDouble)
    renderer.dispose()
    envTex.dispose()
    scene.traverse((o) => {
      if (!o.geometry?.userData?.shared) o.geometry?.dispose?.()
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []
      for (const mt of mats) {
        if (mt.userData?.shared) continue
        if (!mt.map?.userData?.shared) mt.map?.dispose?.()
        mt.dispose?.()
      }
    })
  }

  // live numbers for the HUD: speed (km/h) and gear of a car
  const telemetryOf = (c) => {
    const obj = carObjs.get(c.id)
    const pose = carPose(c)
    const v = c.dnf ? 0 : obj?.userData.speed ?? 0
    const kmh = v * 3.6
    const { gear, rpm } = gearbox(kmh)
    // throttle and brake from the speed profile just ahead: speeding up, holding, or slowing down
    const v0 = speedAt(track, pose.d)
    const v1 = speedAt(track, pose.d + 6 / L)
    const accel = (v0 * (v1 - v0)) / 6
    const moving = v > 1
    const throttle = !moving ? 0 : c.pitTimer > 0 ? 0.3 : accel > 0.4 ? 1 : accel < -3 ? 0 : 0.55 + Math.random() * 0.1
    const brake = !moving || c.pitTimer > 0 ? 0 : Math.max(0, Math.min(1, -accel / 38))
    // the steering: the wheel's angle (radians, left positive), the front wheels' real angle and the corner's curvature
    const sw = obj?.userData.sw?.a ?? 0
    return { kmh, gear, rpm, throttle, brake, d: pose.d, wheel: sw, front: sw / 10, curve: obj?.userData.leftA ?? 0, wheelsOff: obj?.userData.wheelsOff ?? 0, hasLimits: !!sceneryRoot?.userData.onRoad }
  }

  return {
    update,
    threeScene: scene,
    resize,
    dispose,
    setLights: world.setLights,
    modelReady: () => sceneryDone,
    telemetryOf,
    // for the track explorer: a point on the track (x, y up, z, and the way the track runs) and the circuit's own details
    trackAt: (f) => {
      const q = ((f % 1) + 1) % 1
      const p = pointAt(track, q)
      return { x: p.x, y: bridgeHeight(track.bridge, q), z: p.y, yaw: Math.atan2(p.dy, p.dx) }
    },
    trackInfo: track.info ?? null,
    get mode() {
      return cam.mode
    },
    setCamera: (mode) => {
      cam.mode = mode
      cam.mapX = cam.mapZ = 0
      cam.first = true
      cam.tvAt = null
    },
    // the track map: follow the car (zoomed in) or show the whole circuit; dragging pans and the wheel zooms either way
    setMapFollow: (on) => {
      cam.mapFollow = on
      cam.mapX = cam.mapZ = 0
      cam.mapZoom = on ? 0.3 : 1
    },
    follow: (id) => {
      cam.target = id
      cam.first = true
      cam.tvAt = null
    },
    get camera() {
      return cam
    },
  }
}
