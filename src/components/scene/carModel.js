// A 3D car model loaded from a file (public/models/car.glb), used in place of the code-built car on cars close to the camera.
// LOCAL TEST ONLY for now: the file is not in git (see .gitignore) and the game works without it (nothing here runs if it is
// missing). The file is read once; every car shares its geometry and only the two paint materials are copied for the team's colours.
//
// How the file is prepared (see build): it is scaled to the code car's wheelbase, turned so the nose points to +x and set on the
// ground; the meshes are merged by material (a handful of draw calls instead of hundreds); the four wheels are kept apart, each
// around its own centre, so they can spin about the z axis like the code car's wheels do. The file has no textures, so the
// colours are set here by material name; its logos and race numbers are left out.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { buildDriver, buildHelmet, driverCfg } from './f1driver.js'
import { buildRacer, makeRacer } from './racer.js'

const WHEEL_GROUPS = ['Left_Front', 'Right_Front', 'Left_Back', 'Right_Back']
const WHEEL_TILT = (-10 * Math.PI) / 180 // default mounting (-31 stood it exactly upright but looked crooked from the cockpit); // radians: how far the steering wheel is tipped from the model file's own mounting (positive: the top tips back towards the driver)
const DRIVER = false // the driver is left out for now (to come back to); the cockpit shows the car's own seat and steering wheel
const WHEELBASE = 3.55 // the code car's: front axle at x 1.95, rear at -1.6

let template = null
let promise = null
// Turn the front wheels for a steering angle (radians, left positive): Ackermann, so the wheel on the inside of the corner turns more
// than the one outside (the car's track is about 1.6 m, its wheelbase 3.55 m). Both are turned up a little so it shows from a distance.
export function steerFront(steers, delta, show = 2.2) {
  const WB = 3.55, T = 1.6
  const d = Math.min(Math.abs(delta), 0.6)
  const sgn = Math.sign(delta)
  const R = d > 1e-4 ? WB / Math.tan(d) : 1e6
  const inner = Math.atan(WB / Math.max(0.5, R - T / 2))
  const outer = Math.atan(WB / (R + T / 2))
  for (const st of steers) {
    const insideSide = sgn > 0 ? -1 : 1 // a left turn: the left (z negative) wheel is inside
    const a = st.userData.side === insideSide ? inner : outer
    st.rotation.y = sgn * Math.min(0.62, a * show)
  }
}
export const carModel = () => template
// where the driver's eyes are (the Garage's driver's-eyes camera starts here too); the driver's head is fitted round this point
export const eyeOf = (wheelAt) => ({ x: wheelAt.x - 0.33, y: wheelAt.y + 0.14 })

// colours by material name (the file's own materials are plain white)
function recolour(m) {
  const set = (hex, metalness = 0.1, roughness = 0.6) => {
    m.color.set(hex)
    m.metalness = metalness
    m.roughness = roughness
  }
  const n = m.name
  if (/^TIRE/.test(n)) set('#101114', 0, 0.9)
  else if (/carbon/i.test(n)) set('#16181d', 0.45, 0.42)
  else if (/^Paint_[12]$/.test(n)) return // set per team
  else if (/foam|HANDLES/i.test(n)) set('#1d1f25', 0, 0.9)
  else if (/metal|exhaust/i.test(n)) set('#6b7280', 0.8, 0.35)
  else if (/^Mirror$/.test(n)) set('#a9b8cc', 0.3, 0.15)
  else if (/Rear_Light|indicator_lights_back/.test(n)) {
    set('#ff2a2a')
    m.emissive = new THREE.Color('#ff0000')
    m.emissiveIntensity = 1.2
  } else if (/LCD/.test(n)) set('#07090d', 0.2, 0.2)
  else if (/LEDS|indicator_lights/.test(n)) set('#22c55e')
  else if (/SW_/.test(n)) set('#23262d', 0.2, 0.5)
  else if (/Detail|TCAM|generic/i.test(n)) set('#1f2229', 0.3, 0.5)
}
const hidden = (m) => /number|decal/i.test(m.name) // the real team's logos and race numbers

async function build(url) {
  const gltf = await new GLTFLoader().loadAsync(url)
  const root = gltf.scene
  root.updateMatrixWorld(true)
  const centreOf = (name) => {
    const n = root.getObjectByName(name)
    if (!n) throw new Error('no part named ' + name)
    return new THREE.Box3().setFromObject(n).getCenter(new THREE.Vector3())
  }
  const front = centreOf('wheel_fl').add(centreOf('wheel_fr')).multiplyScalar(0.5)
  const rear = centreOf('wheel_bl').add(centreOf('wheel_br')).multiplyScalar(0.5)
  const dir = front.clone().sub(rear)
  dir.y = 0
  const holder = new THREE.Group()
  holder.add(root)
  root.scale.setScalar(WHEELBASE / dir.length())
  root.rotation.y = Math.atan2(dir.z, dir.x)
  holder.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(holder)
  holder.position.y -= box.min.y
  holder.position.z -= box.getCenter(new THREE.Vector3()).z
  holder.updateMatrixWorld(true)
  holder.position.x -= centreOf('wheel_fl').add(centreOf('wheel_bl')).multiplyScalar(0.5).x - 0.175
  holder.updateMatrixWorld(true)

  // gather the meshes (in world space), by wheel or body and by material
  const buckets = new Map()
  holder.traverse((o) => {
    if (!o.isMesh || hidden(o.material)) return
    let w = -1
    for (let p = o.parent; p; p = p.parent) {
      const i = WHEEL_GROUPS.indexOf(p.name)
      if (i >= 0) w = i
      if (p.name === 'Stearing_Wheel') w = 4 // the steering wheel: kept apart, it turns with the steering
    }
    const key = `${w}|${o.material.uuid}`
    if (!buckets.has(key)) buckets.set(key, { w, mat: o.material, geos: [] })
    const geo = o.geometry.clone()
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k)
    if (!geo.attributes.normal) geo.computeVertexNormals()
    const flat = geo.index ? geo.toNonIndexed() : geo
    flat.applyMatrix4(o.matrixWorld)
    buckets.get(key).geos.push(flat)
  })
  const body = []
  const wheels = WHEEL_GROUPS.map(() => ({ center: new THREE.Vector3(), parts: [] }))
  const wheel = { center: new THREE.Vector3(), axis: new THREE.Vector3(-1, 0.3, 0).normalize(), parts: [] } // the steering wheel
  for (const b of buckets.values()) {
    recolour(b.mat)
    const geo = mergeGeometries(b.geos)
    if (!geo) continue
    if (b.w < 0) body.push({ geo, mat: b.mat })
    else if (b.w === 4) wheel.parts.push({ geo, mat: b.mat })
    else wheels[b.w].parts.push({ geo, mat: b.mat })
  }
  // the steering wheel turns about its own centre, along the column: the thin direction of the wheel (seen from the side)
  if (wheel.parts.length) {
    // the column's direction: measured from the file (the wheel is a thin plate; its normal, in the car's frame, is 0.85 along the car and 0.52
    // vertical, with no sideways part). Pointing back, towards where the driver sits; turning about it spins the wheel in its own plane.
    wheel.axis.set(-0.85, -0.52, 0).normalize()
    // the pivot: the middle of the wheel's face (its extent across the plate, both ways), at the plate's average depth - not the middle of
    // the whole box, which the handles and the display pull off to one side
    const U = new THREE.Vector3().crossVectors(wheel.axis, new THREE.Vector3(0, 1, 0)).normalize()
    const V = new THREE.Vector3().crossVectors(wheel.axis, U).normalize()
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9, wSum = 0, wN = 0
    const q = new THREE.Vector3()
    for (const p of wheel.parts) {
      const a = p.geo.attributes.position
      for (let i = 0; i < a.count; i++) {
        q.fromBufferAttribute(a, i)
        const u = q.dot(U), v = q.dot(V)
        u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v)
        wSum += q.dot(wheel.axis); wN++
      }
    }
    // The file has the steering column (a metal shaft about 16 cm long) built into the wheel, running forward from the hub - which sits about
    // 6 cm above the middle of the face. Spun with the wheel it swings round like a crank, which no car does (the column stays still), so the
    // shaft is cut out: the wheel turns about the middle of its rim and the column is taken to be behind the dash.
    let hu = 0, hv = 0
    const metal = wheel.parts.filter((p) => (p.mat.metalness ?? 0) >= 0.7)
    if (metal.length) {
      const rows = []
      for (const p of metal) {
        const a2 = p.geo.attributes.position
        for (let i = 0; i < a2.count; i++) { q.fromBufferAttribute(a2, i); rows.push([q.dot(wheel.axis), q.dot(U), q.dot(V)]) }
      }
      rows.sort((x, y) => x[0] - y[0])
      const hub = rows.slice(0, Math.max(10, Math.floor(rows.length * 0.05)))
      hu = hub.reduce((t, r) => t + r[1], 0) / hub.length
      hv = hub.reduce((t, r) => t + r[2], 0) / hub.length
      const plate = wSum / wN
      const cutD = plate - 0.03 // in front of the wheel's own face
      for (const p of wheel.parts) {
        const pos = p.geo.attributes.position, nor = p.geo.attributes.normal
        const keepP = [], keepN = []
        for (let t = 0; t + 2 < pos.count; t += 3) {
          let cu = 0, cv = 0, cd = 0
          for (let k = 0; k < 3; k++) { q.fromBufferAttribute(pos, t + k); cu += q.dot(U); cv += q.dot(V); cd += q.dot(wheel.axis) }
          cu /= 3; cv /= 3; cd /= 3
          if (cd < cutD && Math.hypot(cu - hu, cv - hv) < 0.04) continue // part of the shaft
          for (let k = 0; k < 3; k++) { keepP.push(pos.getX(t + k), pos.getY(t + k), pos.getZ(t + k)); keepN.push(nor.getX(t + k), nor.getY(t + k), nor.getZ(t + k)) }
        }
        p.geo.dispose()
        p.geo = new THREE.BufferGeometry()
        p.geo.setAttribute('position', new THREE.Float32BufferAttribute(keepP, 3))
        p.geo.setAttribute('normal', new THREE.Float32BufferAttribute(keepN, 3))
      }
    }
    wheel.center.copy(U).multiplyScalar((u0 + u1) / 2).addScaledVector(V, (v0 + v1) / 2).addScaledVector(wheel.axis, wSum / wN)
    wheel.info = { width: u1 - u0, height: v1 - v0, depth: 0, centre: wheel.center.toArray(), axis: wheel.axis.toArray() } // for the Garage's data readout
    for (const p of wheel.parts) p.geo.translate(-wheel.center.x, -wheel.center.y, -wheel.center.z)
  }
  // each wheel turns about its own centre
  for (const w of wheels) {
    const bb = new THREE.Box3()
    for (const p of w.parts) bb.union(new THREE.Box3().setFromBufferAttribute(p.geo.attributes.position))
    bb.getCenter(w.center)
    for (const p of w.parts) p.geo.translate(-w.center.x, -w.center.y, -w.center.z)
  }
  // the mirror glass is taken out of the body and split into the left and right mirror: each shows the road behind (see applyCarModel)
  const mirrors = []
  const mi = body.findIndex((b) => /^Mirror$/.test(b.mat.name))
  if (mi >= 0) {
    const pos = body.splice(mi, 1)[0].geo.attributes.position
    for (const side of [-1, 1]) {
      const v = []
      for (let k = 0; k + 2 < pos.count; k += 3) if (Math.sign((pos.getZ(k) + pos.getZ(k + 1) + pos.getZ(k + 2)) / 3) === side) for (let j = 0; j < 3; j++) v.push(pos.getX(k + j), pos.getY(k + j), pos.getZ(k + j))
      if (!v.length) continue
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
      const bb = new THREE.Box3().setFromBufferAttribute(geo.attributes.position)
      const at = bb.getCenter(new THREE.Vector3())
      // a picture across the glass: left to right as the driver sees it (z grows to the right), bottom to top
      const uv = []
      for (let k = 0; k < v.length; k += 3) uv.push((v[k + 2] - bb.min.z) / Math.max(1e-4, bb.max.z - bb.min.z), (v[k + 1] - bb.min.y) / Math.max(1e-4, bb.max.y - bb.min.y))
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      mirrors.push({ geo, at, side })
    }
  }
  const sw = holder.getObjectByName('Stearing_Wheel')
  const wheelAt = sw ? new THREE.Box3().setFromObject(sw).getCenter(new THREE.Vector3()) : new THREE.Vector3(0.66, 0.7, 0)
  return { body, wheels, wheel, mirrors, wheelAt, racer: null }
}

export function loadCarModel(url = '/models/car.glb') {
  if (!promise) {
    promise = build(url)
      .then(async (t) => {
        if (DRIVER) t.racer = await buildRacer(url.replace('car.glb', 'racer.glb')).catch(() => null)
        return (template = t)
      })
      .catch(() => null)
  }
  return promise
}

// put the model on a car made by makeCar: it starts hidden (the code car shows); setNear(true) swaps to the model
export function applyCarModel(g, { color, color2 }) {
  const t = template
  if (!t || g.userData.model) return
  const paint = {}
  for (const [name, hex] of [['Paint_1', color], ['Paint_2', color2]]) {
    const src = t.body.find((p) => p.mat.name === name)?.mat
    if (src) {
      paint[name] = src.clone()
      paint[name].color.set(hex)
      paint[name].metalness = 0.4
      paint[name].roughness = 0.28
    }
  }
  const mat = (m) => paint[m.name] ?? m
  const group = new THREE.Group()
  const mesh = (p, parent) => {
    const m = new THREE.Mesh(p.geo, mat(p.mat))
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
  }
  for (const p of t.body) mesh(p, group)
  const spins = []
  const steers = []
  t.wheels.forEach((w, i) => {
    const holder = new THREE.Group()
    holder.position.copy(w.center)
    const spin = new THREE.Group() // turns as the car rolls along
    if (i < 2) {
      const steer = new THREE.Group() // the front wheels also turn left and right (about the vertical)
      holder.add(steer)
      steer.add(spin)
      steer.userData.side = Math.sign(w.center.z) || 1 // which side of the car (z grows to the right)
      steers.push(steer)
    } else holder.add(spin)
    for (const p of w.parts) mesh(p, spin)
    group.add(holder)
    spins.push(spin)
  })
  // the steering wheel: it turns with the steering (see turnWheel)
  if (t.wheel.parts.length) {
    const holder = new THREE.Group()
    holder.position.copy(t.wheel.center)
    const spin = new THREE.Group()
    holder.add(spin)
    for (const p of t.wheel.parts) mesh(p, spin)
    group.add(holder)
    g.userData.turnWheel = (a) => spin.quaternion.setFromAxisAngle(t.wheel.axis, -a)
    // how the wheel is mounted: tilt it about the car's side-to-side axis through its own centre (0 = as the model file has it)
    g.userData.tiltWheel = (a) => (holder.rotation.z = a)
    g.userData.wheelInfo = t.wheel.info
    holder.rotation.z = WHEEL_TILT
  }
  // the mirrors: flat panes that show a rear view picture (the race scene draws it into mat.map while the camera is in the car)
  g.userData.mirrors = t.mirrors.map((m) => {
    const mat = new THREE.MeshBasicMaterial({ color: '#7f8ea3', toneMapped: false, side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(m.geo, mat)
    group.add(mesh)
    return { mesh, mat, at: m.at, side: m.side }
  })
  const code = g.children.filter((c) => c.userData.wheel || c.userData.codeBody)
  // the driver, seated in the cockpit and rebuilt when the seat settings change. The racer model (public/models/racer.glb, reworked:
  // team-coloured suit, an F1 helmet made in code) if the file is there, otherwise the driver built wholly in code.
  const dressing = { suit: color, helmet: color2 }
  const eye = eyeOf(t.wheelAt)
  const helmetAt = new THREE.Vector3(eye.x - 0.09, eye.y - 0.02, 0) // the eyes sit in the front of the helmet, just above its middle
  const racer = t.racer ? makeRacer(t.racer, t.wheelAt, color) : null
  const helmet = racer ? buildHelmet({ helmet: color2, stripe: color }) : null
  if (racer) group.add(racer.holder, helmet)
  let driver = null
  let seatKey = ''
  let shown = true
  let hideHead = false
  const show = () => {
    if (racer) {
      racer.holder.visible = shown
      helmet.visible = shown && !hideHead
    } else if (driver) {
      driver.visible = shown
      for (const m of driver.userData.head) m.visible = !hideHead
    }
  }
  const place = () => {
    if (!DRIVER) return
    const key = JSON.stringify(driverCfg)
    if (key === seatKey) return
    seatKey = key
    if (racer) {
      racer.pose(driverCfg, helmetAt.clone().sub(new THREE.Vector3(0.03, 0, 0)))
      helmet.position.copy(racer.head).add(new THREE.Vector3(0.03, 0.0, 0))
    } else {
      if (driver) group.remove(driver)
      driver = buildDriver(t.wheelAt, dressing, driverCfg, helmetAt)
      group.add(driver)
    }
    show()
  }
  if (DRIVER) place()
  g.userData.syncDriver = place
  // the garage can hide the car's body to look at the driver on his own
  g.userData.setBody = (on) => {
    for (const c of group.children) if (c !== racer?.holder && c !== helmet && c !== driver) c.visible = on
  }
  g.userData.setDriver = (on, noHead = false) => {
    shown = on
    hideHead = noHead
    show()
  }
  g.add(group)
  group.visible = false
  g.userData.model = group
  g.userData.steers = steers
  g.userData.wheels = [...(g.userData.wheels ?? []), ...spins] // the code car's wheels turn too (hidden): harmless
  g.userData.setNear = (near) => {
    group.visible = near
    for (const c of code) c.visible = !near
  }
}

// Dress a car made by makeCar in the 3D model. The code-built car is hidden straight away, so it never flashes up while the
// file loads; it only comes back if the file is missing.
export function dressCar(g, livery, after) {
  const code = g.children.filter((c) => c.userData.wheel || c.userData.codeBody)
  for (const c of code) c.visible = false
  const done = (t) => {
    if (t) {
      applyCarModel(g, livery)
      g.userData.setNear?.(true)
    } else for (const c of code) c.visible = true
    after?.()
  }
  if (template) done(template)
  else loadCarModel().then(done)
}
