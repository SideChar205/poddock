// A racing car built from code: an open-wheel single-seater in the team's colours.
// The car points along +x, sits on y = 0, and is about 5.6 m long and 2 m wide.
// Everything round is made from enough pieces to look smooth, and bodywork is lofted through
// smoothly interpolated cross-sections, so there are no visible facets.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { makeDriver } from './driver.js'

// ---- smooth bodywork ("loft") ----
// sections: { x, w (half width), y0 (bottom), y1 (top), z (centre sideways) }, from front to back
const KEYS = ['x', 'w', 'y0', 'y1', 'z']
function densify(sections, sub) {
  // Catmull-Rom through the sections, so the surface curves smoothly from one to the next
  const out = []
  const n = sections.length
  const get = (i) => sections[Math.max(0, Math.min(n - 1, i))]
  for (let i = 0; i < n - 1; i++) {
    const [p0, p1, p2, p3] = [get(i - 1), get(i), get(i + 1), get(i + 2)]
    for (let k = 0; k < sub; k++) {
      const t = k / sub
      const t2 = t * t
      const t3 = t2 * t
      const s = {}
      for (const key of KEYS) {
        const a = p0[key] ?? 0
        const b = p1[key] ?? 0
        const c = p2[key] ?? 0
        const d = p3[key] ?? 0
        s[key] = 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      }
      s.w = Math.max(0.004, s.w)
      if (s.y1 - s.y0 < 0.008) s.y1 = s.y0 + 0.008
      out.push(s)
    }
  }
  out.push({ ...sections[n - 1] })
  return out
}

function loft(sections, { round = 2.6, ring = 40, sub = 7, bulge = 0 } = {}) {
  const secs = densify(sections, sub)
  // close each end with a few shrinking sections, so the tips are rounded rather than flat
  const capFront = []
  const capBack = []
  const first = secs[0]
  const last = secs[secs.length - 1]
  for (const [k, f] of [[1, 0.75], [2, 0.45], [3, 0.12]]) {
    const cy0 = (first.y0 + first.y1) / 2
    const hy0 = (first.y1 - first.y0) / 2
    capFront.unshift({ ...first, x: first.x + k * 0.012, w: first.w * f, y0: cy0 - hy0 * f, y1: cy0 + hy0 * f })
    const cy1 = (last.y0 + last.y1) / 2
    const hy1 = (last.y1 - last.y0) / 2
    capBack.push({ ...last, x: last.x - k * 0.012, w: last.w * f, y0: cy1 - hy1 * f, y1: cy1 + hy1 * f })
  }
  const all = [...capFront, ...secs, ...capBack]
  const pos = []
  const idx = []
  const e = 2 / round
  for (const s of all) {
    const cy = (s.y0 + s.y1) / 2
    const hy = (s.y1 - s.y0) / 2
    for (let i = 0; i < ring; i++) {
      const a = (i / ring) * Math.PI * 2
      const c = Math.cos(a)
      const sn = Math.sin(a)
      let zz = Math.sign(c) * Math.pow(Math.abs(c), e) * s.w
      const yy = Math.sign(sn) * Math.pow(Math.abs(sn), e) * hy
      // a little wider at the top than the bottom (bodywork tucks in underneath)
      if (bulge) zz *= 1 + bulge * (yy / Math.max(hy, 1e-3))
      pos.push(s.x, cy + yy, (s.z ?? 0) + zz)
    }
  }
  for (let k = 0; k < all.length - 1; k++)
    for (let i = 0; i < ring; i++) {
      const a = k * ring + i
      const b = k * ring + ((i + 1) % ring)
      const c = (k + 1) * ring + i
      const d = (k + 1) * ring + ((i + 1) % ring)
      idx.push(a, b, c, b, d, c)
    }
  // the very tips
  for (const [k, flip, s] of [[0, true, all[0]], [all.length - 1, false, all[all.length - 1]]]) {
    const centre = pos.length / 3
    pos.push(s.x + (flip ? 0.006 : -0.006), (s.y0 + s.y1) / 2, s.z ?? 0)
    for (let i = 0; i < ring; i++) {
      const a = k * ring + i
      const b = k * ring + ((i + 1) % ring)
      if (flip) idx.push(centre, b, a)
      else idx.push(centre, a, b)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

// ---- wings: a real aerofoil section, extruded across the car ----
// chord along x (leading edge at +x), span along z, centred
function aerofoil(chord, thick, span, camber = 0.04) {
  const N = 28
  const top = []
  const bottom = []
  for (let i = 0; i <= N; i++) {
    const t = 1 - Math.cos((i / N) * Math.PI) // more points at the rounded leading edge
    const u = t / 2 // 0 .. 1 along the chord
    const half = 5 * thick * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4) // NACA thickness
    const mean = camber * 4 * u * (1 - u)
    top.push([-u * chord, (mean + half) * chord])
    bottom.push([-u * chord, (mean - half) * chord])
  }
  const shape = new THREE.Shape()
  shape.moveTo(top[0][0], top[0][1])
  for (const p of top.slice(1)) shape.lineTo(p[0], p[1])
  for (const p of bottom.reverse()) shape.lineTo(p[0], p[1])
  const geo = new THREE.ExtrudeGeometry(shape, { depth: span, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.004, bevelSegments: 3, curveSegments: 1 })
  geo.translate(0, 0, -span / 2)
  geo.computeVertexNormals()
  return geo
}

// a rounded tyre (lathe profile), axis along z
function tyreGeometry(r, w) {
  const pts = []
  const side = w / 2
  const shoulder = Math.min(0.1, r * 0.3)
  const inner = r * 0.6
  pts.push(new THREE.Vector2(inner, -side + 0.02))
  pts.push(new THREE.Vector2(inner + 0.02, -side))
  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * (Math.PI / 2)
    pts.push(new THREE.Vector2(r - shoulder + Math.cos(a) * shoulder, -side + shoulder + Math.sin(a) * shoulder))
  }
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * (Math.PI / 2)
    pts.push(new THREE.Vector2(r - shoulder + Math.cos(a) * shoulder, side - shoulder + Math.sin(a) * shoulder))
  }
  pts.push(new THREE.Vector2(inner + 0.02, side))
  pts.push(new THREE.Vector2(inner, side - 0.02))
  const geo = new THREE.LatheGeometry(pts, 64)
  geo.rotateX(Math.PI / 2)
  return geo
}

// a wheel rim: a dished disc (lathe), axis along z, facing +z
function rimGeometry(r, w) {
  const pts = [
    new THREE.Vector2(0.001, -w * 0.1),
    new THREE.Vector2(r * 0.25, -w * 0.12),
    new THREE.Vector2(r * 0.55, w * 0.18),
    new THREE.Vector2(r * 0.92, w * 0.42),
    new THREE.Vector2(r, w * 0.45),
    new THREE.Vector2(r, -w * 0.45),
    new THREE.Vector2(r * 0.92, -w * 0.47),
  ]
  const geo = new THREE.LatheGeometry(pts, 48)
  geo.rotateX(Math.PI / 2)
  return geo
}

// rounded boxes, made once per size
const boxCache = new Map()
function rbox(sx, sy, sz, radius) {
  const r = Math.min(radius ?? Math.min(sx, sy, sz) * 0.45, Math.min(sx, sy, sz) / 2 - 1e-4)
  const key = `${sx}|${sy}|${sz}|${r}`
  if (!boxCache.has(key)) {
    const g = new RoundedBoxGeometry(sx, sy, sz, 4, Math.max(0.001, r))
    g.userData.shared = true
    boxCache.set(key, g)
  }
  return boxCache.get(key)
}

// a racing number on a little decal
const numberCache = new Map()
function numberTexture(n, color, bg) {
  const key = `${n}${color}${bg}`
  if (numberCache.has(key)) return numberCache.get(key)
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const g = c.getContext('2d')
  g.fillStyle = bg
  g.beginPath()
  g.roundRect(8, 8, 240, 112, 26)
  g.fill()
  g.fillStyle = color
  g.font = 'italic 900 92px "Titillium Web", "Segoe UI", sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(String(n), 128, 70)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  t.userData.shared = true
  numberCache.set(key, t)
  return t
}

// light or dark text for a colour
function readableOn(hex) {
  const v = parseInt(hex.slice(1), 16)
  const l = 0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)
  return l > 150 ? '#111827' : '#ffffff'
}

// ---- parts shared by every car ----
const shared = {}
function parts() {
  if (shared.geo) return shared
  shared.carbon = new THREE.MeshStandardMaterial({ color: '#16181d', metalness: 0.5, roughness: 0.42 })
  shared.dark = new THREE.MeshStandardMaterial({ color: '#07080a', roughness: 0.8 })
  shared.rubber = new THREE.MeshStandardMaterial({ color: '#121215', roughness: 0.9 })
  shared.rim = new THREE.MeshStandardMaterial({ color: '#2b3038', metalness: 0.85, roughness: 0.28 })
  shared.light = new THREE.MeshStandardMaterial({ color: '#ff2a2a', emissive: '#ff0000', emissiveIntensity: 1.6 })
  shared.visor = new THREE.MeshStandardMaterial({ color: '#0b0f19', metalness: 0.95, roughness: 0.08 })
  shared.mirror = new THREE.MeshStandardMaterial({ color: '#a9b8cc', metalness: 0.2, roughness: 0.15, emissive: '#3b4a60', emissiveIntensity: 0.4 })
  shared.buttons = ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#f472b6', '#f8fafc'].map((c) => new THREE.MeshBasicMaterial({ color: c }))
  shared.leds = ['#22c55e', '#22c55e', '#22c55e', '#ef4444', '#ef4444', '#ef4444', '#38bdf8', '#38bdf8', '#38bdf8'].map((c) => new THREE.MeshBasicMaterial({ color: c }))
  shared.screen = new THREE.MeshBasicMaterial({ map: wheelDisplay() })
  for (const k of ['carbon', 'dark', 'rubber', 'rim', 'light', 'visor', 'mirror', 'screen']) shared[k].userData.shared = true
  for (const m of [...shared.buttons, ...shared.leds]) m.userData.shared = true

  const G = {
    chassis: loft(
      [
        { x: 2.98, w: 0.05, y0: 0.19, y1: 0.25 },
        { x: 2.7, w: 0.1, y0: 0.17, y1: 0.32 },
        { x: 2.2, w: 0.15, y0: 0.15, y1: 0.41 },
        { x: 1.6, w: 0.22, y0: 0.13, y1: 0.51 },
        { x: 1.05, w: 0.3, y0: 0.11, y1: 0.6 },
        { x: 0.55, w: 0.37, y0: 0.1, y1: 0.65 },
        { x: -0.1, w: 0.39, y0: 0.1, y1: 0.67 },
        { x: -0.75, w: 0.35, y0: 0.1, y1: 0.65 },
        { x: -1.45, w: 0.23, y0: 0.12, y1: 0.53 },
        { x: -2.0, w: 0.14, y0: 0.18, y1: 0.42 },
        { x: -2.25, w: 0.08, y0: 0.23, y1: 0.34 },
      ],
      { round: 2.5, bulge: 0.08 },
    ),
    chassisNew: loft(
      [
        { x: 2.98, w: 0.06, y0: 0.2, y1: 0.31 },
        { x: 2.7, w: 0.11, y0: 0.18, y1: 0.4 },
        { x: 2.2, w: 0.17, y0: 0.16, y1: 0.52 },
        { x: 1.6, w: 0.24, y0: 0.14, y1: 0.6 },
        { x: 1.05, w: 0.3, y0: 0.12, y1: 0.66 },
        { x: 0.55, w: 0.37, y0: 0.1, y1: 0.65 },
        { x: -0.1, w: 0.39, y0: 0.1, y1: 0.67 },
        { x: -0.75, w: 0.35, y0: 0.1, y1: 0.65 },
        { x: -1.45, w: 0.23, y0: 0.12, y1: 0.53 },
        { x: -2.0, w: 0.14, y0: 0.18, y1: 0.42 },
        { x: -2.25, w: 0.08, y0: 0.23, y1: 0.34 },
      ],
      { round: 2.5, bulge: 0.08 },
    ),
    pods: [1, -1].map((s) =>
      loft(
        [
          { x: 0.78, w: 0.09, y0: 0.17, y1: 0.42, z: s * 0.55 },
          { x: 0.62, w: 0.22, y0: 0.13, y1: 0.56, z: s * 0.6 },
          { x: 0.2, w: 0.26, y0: 0.11, y1: 0.58, z: s * 0.62 },
          { x: -0.5, w: 0.24, y0: 0.11, y1: 0.5, z: s * 0.57 },
          { x: -1.2, w: 0.15, y0: 0.13, y1: 0.36, z: s * 0.45 },
          { x: -1.75, w: 0.05, y0: 0.16, y1: 0.23, z: s * 0.3 },
        ],
        { round: 2.4, bulge: 0.1 },
      ),
    ),
    airbox: loft(
      [
        { x: 0.18, w: 0.1, y0: 0.62, y1: 0.93 },
        { x: -0.25, w: 0.16, y0: 0.6, y1: 1.03 },
        { x: -0.85, w: 0.14, y0: 0.56, y1: 0.92 },
        { x: -1.5, w: 0.07, y0: 0.45, y1: 0.7 },
        { x: -2.05, w: 0.03, y0: 0.36, y1: 0.5 },
      ],
      { round: 2.2 },
    ),
    airboxNew: loft(
      [
        { x: -0.08, w: 0.1, y0: 0.6, y1: 0.9 },
        { x: -0.25, w: 0.16, y0: 0.6, y1: 1.03 },
        { x: -0.85, w: 0.14, y0: 0.56, y1: 0.92 },
        { x: -1.5, w: 0.07, y0: 0.45, y1: 0.7 },
        { x: -2.05, w: 0.03, y0: 0.36, y1: 0.5 },
      ],
      { round: 2.2 },
    ),
    helmet: new THREE.SphereGeometry(0.17, 40, 28),
    visor: new THREE.SphereGeometry(0.173, 40, 14, -0.95, 1.9, 1.15, 0.5),
    haloOld: new THREE.TorusGeometry(0.34, 0.034, 14, 56, Math.PI),
    pillarOld: rbox(0.045, 0.26, 0.04, 0.018),
    steering: rbox(0.05, 0.13, 0.27, 0.03),
    // the halo: a thick arch from behind the driver's shoulders, over the head, to the pillar at the front
    halo: new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.08, 0.58, -0.3), new THREE.Vector3(0.02, 0.72, -0.31), new THREE.Vector3(0.22, 0.91, -0.3), new THREE.Vector3(0.55, 0.97, -0.19), new THREE.Vector3(0.88, 0.97, 0),
        new THREE.Vector3(0.55, 0.97, 0.19), new THREE.Vector3(0.22, 0.91, 0.3), new THREE.Vector3(0.02, 0.72, 0.31), new THREE.Vector3(-0.08, 0.58, 0.3),
      ]),
      60, 0.024, 12,
    ),
    pillar: new THREE.CylinderGeometry(0.022, 0.03, 1, 12),
    cockpitRim: new THREE.TorusGeometry(1, 0.1, 8, 48).rotateX(-Math.PI / 2).scale(0.43, 0.45, 0.27),
    wheelBody: rbox(0.04, 0.12, 0.24, 0.015),
    wheelGrip: rbox(0.05, 0.17, 0.055, 0.02),
    wheelScreen: new THREE.PlaneGeometry(0.115, 0.063).rotateY(-Math.PI / 2),
    led: rbox(0.006, 0.008, 0.009, 0.002),
    button: new THREE.CylinderGeometry(0.009, 0.009, 0.008, 10).rotateZ(Math.PI / 2),
    inlet: new THREE.CircleGeometry(1, 40),
    floor: (() => {
      const s = new THREE.Shape()
      s.moveTo(1.7, 0.28)
      s.quadraticCurveTo(1.2, 0.36, 0.9, 0.56)
      s.quadraticCurveTo(0.75, 0.9, 0.5, 0.9)
      s.lineTo(-1.5, 0.9)
      s.quadraticCurveTo(-2.25, 0.85, -2.25, 0.45)
      s.lineTo(-2.25, -0.45)
      s.quadraticCurveTo(-2.25, -0.85, -1.5, -0.9)
      s.lineTo(0.5, -0.9)
      s.quadraticCurveTo(0.75, -0.9, 0.9, -0.56)
      s.quadraticCurveTo(1.2, -0.36, 1.7, -0.28)
      s.closePath()
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.012, bevelSegments: 3, curveSegments: 16 })
      g.rotateX(Math.PI / 2)
      g.translate(0, 0.11, 0)
      return g
    })(),
    frontMain: aerofoil(0.5, 0.1, 1.94, 0.05),
    frontFlap: aerofoil(0.26, 0.12, 1.86, 0.08),
    frontFlap2: aerofoil(0.18, 0.12, 1.8, 0.08),
    rearMain: aerofoil(0.46, 0.12, 1.2, 0.06),
    rearFlap: aerofoil(0.28, 0.12, 1.2, 0.08),
    beam: aerofoil(0.32, 0.14, 0.96, 0.05),
    frontPlate: rbox(0.62, 0.27, 0.03, 0.012),
    rearPlate: rbox(0.68, 0.76, 0.035, 0.03),
    fin: rbox(0.72, 0.25, 0.025, 0.012),
    pylon: rbox(0.07, 0.18, 0.05, 0.02),
    support: rbox(0.06, 0.52, 0.05, 0.02),
    rainLight: rbox(0.04, 0.09, 0.14, 0.015),
    stripeTop: rbox(1.6, 0.012, 0.12, 0.005),
    stripePod: rbox(0.95, 0.07, 0.02, 0.008),
    mirrorHousing: rbox(0.08, 0.045, 0.12, 0.02),
    mirrorStalk: new THREE.CylinderGeometry(0.012, 0.012, 1, 10),
    frontTyre: tyreGeometry(0.34, 0.34),
    rearTyre: tyreGeometry(0.37, 0.42),
    frontRim: rimGeometry(0.205, 0.34),
    rearRim: rimGeometry(0.222, 0.42),
    stripeF: new THREE.TorusGeometry(0.255, 0.02, 12, 72),
    stripeR: new THREE.TorusGeometry(0.275, 0.022, 12, 72),
    spoke: rbox(0.36, 0.03, 0.012, 0.006),
    hub: new THREE.CylinderGeometry(0.05, 0.05, 0.06, 24).rotateX(Math.PI / 2),
    arm: new THREE.CylinderGeometry(0.017, 0.017, 1, 10),
    number: new THREE.PlaneGeometry(0.42, 0.21),
    ring: new THREE.RingGeometry(2.85, 3.05, 96),
    contact: new THREE.PlaneGeometry(6.2, 2.5),
  }
  for (const g of Object.values(G)) if (g?.isBufferGeometry) g.userData.shared = true
  for (const g of G.pods) g.userData.shared = true
  shared.geo = G
  return shared
}

// the steering wheel's display (the same on every car: gear, speed and lap are not live)
function wheelDisplay() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 140
  const x = c.getContext('2d')
  x.fillStyle = '#05070b'
  x.fillRect(0, 0, 256, 140)
  x.fillStyle = '#9ca3af'
  x.font = '600 15px sans-serif'
  x.fillText('LAP', 10, 20)
  x.fillText('POS', 10, 82)
  x.fillStyle = '#f8fafc'
  x.font = '800 24px sans-serif'
  x.fillText('1/1', 10, 46)
  x.fillText('P1', 10, 108)
  x.textAlign = 'center'
  x.fillStyle = '#facc15'
  x.font = '900 92px sans-serif'
  x.fillText('N', 128, 92)
  x.fillStyle = '#e5e7eb'
  x.font = '700 24px sans-serif'
  x.fillText('0 km/h', 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.userData.shared = true
  return t
}

// a blurred dark patch: the contact shadow under a car
let contactMat = null
function contactMaterial() {
  if (contactMat) return contactMat
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(128, 64, 8, 128, 64, 64)
  grad.addColorStop(0, 'rgba(0,0,0,0.75)')
  grad.addColorStop(0.6, 'rgba(0,0,0,0.45)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.setTransform(2, 0, 0, 1, -128, 0) // stretch the circle into a long oval
  g.fillStyle = grad
  g.fillRect(0, 0, 256, 128)
  const t = new THREE.CanvasTexture(c)
  t.userData.shared = true
  contactMat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
  contactMat.userData.shared = true
  return contactMat
}

// tyre compound colours (the stripe on the tyre's side)
const COMPOUND = { soft: '#ef4444', medium: '#facc15', hard: '#f1f5f9' }

export function makeCar({ color, color2, number = 1, highlight = false, detail = 'high', newCockpit = false }) {
  const S = parts()
  const G = S.geo
  const g = new THREE.Group()
  const body = new THREE.MeshStandardMaterial({ color, metalness: 0.4, roughness: 0.26 })
  const accent = new THREE.MeshStandardMaterial({ color: color2, metalness: 0.35, roughness: 0.32 })
  const stripeMat = new THREE.MeshStandardMaterial({ color: COMPOUND.medium, roughness: 0.55 })
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = g) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.castShadow = true
    parent.add(m)
    return m
  }

  // bodywork
  add(G.floor, S.carbon)
  add(newCockpit ? G.chassisNew : G.chassis, body)
  for (const pod of G.pods) add(pod, body)
  add(newCockpit ? G.airboxNew : G.airbox, body)
  // livery: a stripe along the nose, the shark fin
  add(G.stripeTop, accent, 1.6, newCockpit ? 0.57 : 0.468, 0).rotation.z = newCockpit ? -0.15 : -0.18
  add(G.fin, accent, -0.98, 0.86, 0)
  // air intakes (sidepods and the airbox above the driver's head)
  for (const s of [1, -1]) {
    const inlet = add(G.inlet, S.dark, 0.79, 0.3, s * 0.56)
    inlet.rotation.y = Math.PI / 2
    inlet.scale.set(0.075, 0.12, 1)
    inlet.castShadow = false
  }
  const scoop = add(G.inlet, S.dark, 0.19, 0.8, 0)
  scoop.rotation.y = Math.PI / 2
  scoop.scale.set(0.08, 0.1, 1)
  scoop.castShadow = false

  // the cockpit, the driver and the halo
  const cockpit = add(G.inlet, S.dark, 0.3, 0.672, 0)
  cockpit.rotation.x = -Math.PI / 2
  cockpit.scale.set(0.42, 0.26, 1)
  cockpit.castShadow = false
  // ON HOLD (see docs/versions/0.17.0.md): the new cockpit, driver and wheel are only built for the garage page (newCockpit)
  if (newCockpit) {
  add(G.cockpitRim, S.dark, 0.3, 0.68, 0) // the padded rim round the opening
  // the steering wheel: leaning towards the driver, with the display, the shift lights and the buttons
  const wheelTilt = new THREE.Group()
  wheelTilt.position.set(0.66, 0.7, 0)
  wheelTilt.rotation.z = -0.45
  g.add(wheelTilt)
  wheelTilt.updateMatrix()
  const spin = new THREE.Group() // turns with the steering
  wheelTilt.add(spin)
  add(G.wheelBody, S.carbon, 0, 0, 0, spin)
  add(G.wheelScreen, S.screen, -0.0215, 0.012, 0, spin).castShadow = false
  for (let i = 0; i < 9; i++) add(G.led, S.leds[i], -0.021, 0.063, (i - 4) * 0.011, spin).castShadow = false
  for (const s of [1, -1]) {
    add(G.wheelGrip, S.dark, 0, -0.02, s * 0.15, spin)
    for (let k = 0; k < 6; k++) add(G.button, S.buttons[(k + (s > 0 ? 3 : 0)) % 6], -0.022, 0.04 - Math.floor(k / 2) * 0.025, s * (0.075 + (k % 2) * 0.02), spin).castShadow = false
  }
  // the driver (a separate model) with the gloves on the grips
  const driver = makeDriver(accent)
  g.add(driver)
  const grip = new THREE.Vector3()
  const hold = (angle) => {
    spin.rotation.x = angle
    for (const s of [1, -1]) {
      // the glove's place on the grip, turned with the wheel, then into the car's coordinates
      const y = -0.015
      const z = s * 0.15
      grip.set(-0.05, y * Math.cos(angle) - z * Math.sin(angle), y * Math.sin(angle) + z * Math.cos(angle)).applyMatrix4(wheelTilt.matrix)
      driver.userData.setHands(s, grip)
    }
  }
  hold(0)
  g.userData.setSteer = hold
  g.userData.driver = driver
  g.userData.eye = new THREE.Vector3(0.3, 0.8, 0) // where the driver's eyes are (for the driver's view)
  // the halo: a thick arch over the head, with the pillar down to the nose
  add(G.halo, S.carbon)
  const joint = new THREE.Vector3(0.88, 0.97, 0)
  const base = new THREE.Vector3(1.0, 0.58, 0)
  const pillar = add(G.pillar, S.carbon, (joint.x + base.x) / 2, (joint.y + base.y) / 2, 0)
  pillar.scale.y = joint.distanceTo(base)
  pillar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), joint.clone().sub(base).normalize())
  } else {
    // the original cockpit: the helmet, a small wheel, a thin halo arch and its pillar
    const helmet = add(G.helmet, accent, 0.28, 0.79, 0)
    const visor = add(G.visor, S.visor, 0.28, 0.79, 0)
    visor.rotation.set(0, Math.PI / 2, 0)
    const wheel = add(G.steering, S.carbon, 0.56, 0.66, 0)
    wheel.rotation.z = -0.5
    const screen = add(G.inlet, S.mirror, 0.548, 0.68, 0)
    screen.rotation.set(0, -Math.PI / 2, 0)
    screen.rotation.order = 'YXZ'
    screen.scale.set(0.05, 0.028, 1)
    const halo = add(G.haloOld, S.carbon, 0.42, 0.83, 0)
    halo.rotation.set(Math.PI / 2, 0, Math.PI / 2)
    add(G.pillarOld, S.carbon, 0.76, 0.74, 0).rotation.z = -0.55
    void helmet
    void visor
  }
  // mirrors
  for (const s of [1, -1]) {
    add(G.mirrorHousing, body, 0.8, 0.73, s * 0.5)
    const glass = add(G.inlet, S.mirror, 0.758, 0.73, s * 0.5)
    glass.rotation.y = -Math.PI / 2
    glass.scale.set(0.05, 0.018, 1)
    glass.castShadow = false
    const from = new THREE.Vector3(0.77, 0.65, s * 0.27)
    const to = new THREE.Vector3(0.8, 0.72, s * 0.47)
    const stalk = add(G.mirrorStalk, S.carbon, (from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2)
    stalk.scale.y = from.distanceTo(to)
    stalk.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())
  }

  // front wing: main plane, two flaps in the second colour, endplates in the main colour
  add(G.frontMain, S.carbon, 3.1, 0.09, 0)
  add(G.frontFlap, accent, 2.78, 0.15, 0).rotation.z = 0.32
  add(G.frontFlap2, accent, 2.6, 0.22, 0).rotation.z = 0.55
  for (const s of [1, -1]) {
    add(G.frontPlate, body, 2.82, 0.19, s * 0.98)
    add(G.pylon, S.carbon, 2.5, 0.2, s * 0.14)
  }
  // rear wing: endplates, main plane, flap, beam wing, supports, rain light
  for (const s of [1, -1]) add(G.rearPlate, body, -2.52, 0.86, s * 0.62)
  add(G.rearMain, S.carbon, -2.25, 0.96, 0).rotation.z = 0.12
  add(G.rearFlap, accent, -2.57, 1.11, 0).rotation.z = 0.38
  add(G.beam, S.carbon, -2.15, 0.46, 0).rotation.z = 0.1
  add(G.support, S.carbon, -2.3, 0.66, 0)
  add(G.rainLight, S.light, -2.47, 0.3, 0)

  // racing numbers: on the nose (readable from the front, like the real thing) and both sides of the engine cover
  const numMat = new THREE.MeshBasicMaterial({ map: numberTexture(number, readableOn(color2), color2), transparent: true, toneMapped: false })
  const n1 = add(G.number, numMat, 1.72, newCockpit ? 0.6 : 0.508, 0)
  n1.rotation.set(-Math.PI / 2, 0, Math.PI / 2)
  n1.scale.setScalar(0.7)
  n1.castShadow = false
  for (const s of [1, -1]) {
    const n = add(G.number, numMat, -0.62, 0.8, s * 0.157)
    n.rotation.y = s > 0 ? 0 : Math.PI
    n.scale.setScalar(0.8)
    n.castShadow = false
  }

  // wheels (each spins inside its own holder), with the compound stripe on the outer wall
  const wheels = []
  for (const [x, z, front] of [[1.95, 0.83, true], [1.95, -0.83, true], [-1.6, 0.8, false], [-1.6, -0.8, false]]) {
    const r = front ? 0.34 : 0.37
    const w = front ? 0.34 : 0.42
    const holder = new THREE.Group()
    holder.userData.wheel = true
    holder.position.set(x, r, z)
    g.add(holder)
    const spin = new THREE.Group()
    holder.add(spin)
    const out = Math.sign(z)
    // the parts sit in an inner group turned so the rim's dish always faces outwards
    const inner = new THREE.Group()
    if (out < 0) inner.rotation.y = Math.PI
    spin.add(inner)
    add(front ? G.frontTyre : G.rearTyre, S.rubber, 0, 0, 0, inner)
    add(front ? G.frontRim : G.rearRim, S.rim, 0, 0, 0, inner)
    const st = add(front ? G.stripeF : G.stripeR, stripeMat, 0, 0, w / 2 - 0.004, inner)
    st.castShadow = false
    for (let k = 0; k < 5; k++) {
      const sp = add(G.spoke, S.carbon, 0, 0, w * 0.47, inner)
      sp.scale.x = (front ? 0.205 : 0.222) / 0.18
      sp.rotation.z = (k * Math.PI) / 5
      sp.castShadow = false
    }
    add(G.hub, S.rim, 0, 0, w * 0.5, inner).castShadow = false
    wheels.push(spin)
    if (detail === 'high') {
      // suspension: two wishbone arms and a push rod from the body to the wheel
      for (const [dy, dx] of [[0.07, 0.2], [0.07, -0.2], [-0.07, 0.18], [-0.07, -0.18]]) {
        const from = new THREE.Vector3(x + dx, r + dy, out * 0.28)
        const to = new THREE.Vector3(x, r + dy * 0.5, z - out * (w / 2 + 0.01))
        const arm = add(G.arm, S.carbon)
        arm.position.copy(from).add(to).multiplyScalar(0.5)
        arm.scale.y = from.distanceTo(to)
        arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())
        arm.castShadow = false
      }
    }
  }

  // the bodywork sits low, like a real car (about 3 cm of ride height under the floor); the wheels stay on the ground
  const bodyGroup = new THREE.Group()
  bodyGroup.position.y = -0.065
  bodyGroup.userData.codeBody = true
  for (const child of [...g.children]) if (!child.userData.wheel) bodyGroup.add(child)
  g.add(bodyGroup)
  // a soft shadow right under the car, so it always looks planted on the road
  const contact = new THREE.Mesh(G.contact, contactMaterial())
  contact.rotation.x = -Math.PI / 2
  contact.position.set(0.2, 0.012, 0)
  contact.renderOrder = 1
  g.add(contact)

  // a glowing ring under your own cars, so you can spot them
  if (highlight) {
    const ring = new THREE.Mesh(G.ring, new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }))
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.06
    g.add(ring)
    g.userData.ring = ring
  }
  g.userData.wheels = wheels
  g.userData.livery = { color, color2 }
  g.userData.tyre = null
  // show the tyre compound on the stripe
  g.userData.setTyre = (t) => {
    if (g.userData.tyre === t) return
    g.userData.tyre = t
    stripeMat.color.set(COMPOUND[t] ?? COMPOUND.medium)
  }
  return g
}

// a stable racing number from a driver id (2..99)
export function carNumber(id) {
  let h = 7
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) % 9973
  return 2 + (h % 98)
}
