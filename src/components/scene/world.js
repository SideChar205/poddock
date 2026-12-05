// Everything around the cars: sky, ground, the circuit, kerbs, walls, the pits, grandstands, trees, buildings, water.
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { pointAt } from '../../game/geometry.js'
import { distanceAt } from '../../game/profile.js'
import { bridgeHeight } from '../../game/elevation.js'
import { ribbon, wall, TRACK_WIDTH } from './ribbon.js'
import * as TX from './textures.js'

const HALF = TRACK_WIDTH / 2
const rand = (a, b) => a + Math.random() * (b - a)
const pickW = (list) => {
  // list of [value, ..., weight]: pick by weight (the last item)
  const total = list.reduce((a, x) => a + x.at(-1), 0)
  let r = Math.random() * total
  for (const x of list) if ((r -= x.at(-1)) <= 0) return x
  return list[0]
}

// a gradient sky that ignores fog
function skyDome(top, bottom) {
  const geo = new THREE.SphereGeometry(5200, 32, 16)
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, bottom: { value: new THREE.Color(bottom) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader:
      'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(normalize(vP).y * 2.2, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, pow(h, 0.7)), 1.0); }',
  })
  const m = new THREE.Mesh(geo, mat)
  m.renderOrder = -10
  return m
}

// ---------- tree / prop shapes (each: [trunk geometry, crown geometry]) ----------
function treeShapes() {
  const pineCrown = mergeGeometries([
    new THREE.ConeGeometry(4.2, 7, 9).translate(0, 5.5, 0),
    new THREE.ConeGeometry(3.3, 6, 9).translate(0, 8.5, 0),
    new THREE.ConeGeometry(2.2, 4.5, 9).translate(0, 11.2, 0),
  ])
  // leafy crowns: smooth blobs (vertices merged so the shading is soft, not faceted)
  const blob = (r, x, y, z) => {
    const g = new THREE.IcosahedronGeometry(r, 1)
    g.deleteAttribute('normal')
    g.deleteAttribute('uv')
    const m = mergeVertices(g)
    const pos = m.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      // a little lumpy, like foliage
      const k = 1 + (Math.sin(i * 12.9898) * 43758.5453 % 1) * 0.12
      pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k)
    }
    m.translate(x, y, z)
    m.computeVertexNormals()
    return m
  }
  const roundCrown = mergeGeometries([blob(4, 0, 7, 0), blob(3, 2, 8.5, 1), blob(2.8, -1.8, 8, -1.2)])
  const palmLeaves = []
  for (let k = 0; k < 7; k++) {
    const leaf = new THREE.BoxGeometry(5.5, 0.15, 1.1).translate(2.6, 0, 0)
    leaf.rotateZ(-0.35)
    leaf.rotateY((k / 7) * Math.PI * 2)
    palmLeaves.push(leaf.translate(0, 11, 0))
  }
  const palmCrown = mergeGeometries(palmLeaves)
  const rock = new THREE.DodecahedronGeometry(3, 0).scale(1.4, 0.7, 1).translate(0, 1, 0)
  return {
    pine: [new THREE.CylinderGeometry(0.4, 0.6, 3, 6).translate(0, 1.5, 0), pineCrown],
    round: [new THREE.CylinderGeometry(0.45, 0.7, 5, 6).translate(0, 2.5, 0), roundCrown],
    palm: [new THREE.CylinderGeometry(0.3, 0.45, 11, 6).translate(0, 5.5, 0), palmCrown],
    rock: [null, rock],
  }
}

export function buildWorld({ scene, track, theme, inside, pitOff, pitD, cars, index, pitOffset = 24, compact = false }) {
  const PIT_LANE_OUTER = pitOffset + 4.5 // the fast lane is 9 m wide
  const L = track.length
  const xs = track.pts.map((p) => p[0])
  const zs = track.pts.map((p) => p[1])
  const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) }
  const span = Math.max(box.maxX - box.minX, box.maxZ - box.minZ)
  const cx = (box.minX + box.maxX) / 2
  const cz = (box.minZ + box.maxZ) / 2
  // is a point clear of the circuit (apart from the part of it we're building next to)?
  const clear = (minGap, skip = 90) => (x, z, f) => index.dist(x, z, f, skip) > minGap
  const awayFromTrack = (x, z, gap) => index.dist(x, z, null, 0, Math.ceil(gap / index.cell) + 1) > gap
  const add = (geo, mat, opts = {}) => {
    const m = new THREE.Mesh(geo, mat)
    m.receiveShadow = opts.receive ?? true
    m.castShadow = opts.cast ?? false
    scene.add(m)
    return m
  }

  // ---- sky, light colours, ground ----
  const sky = skyDome(theme.sky[0], theme.sky[1])
  scene.add(sky)
  const ground = add(
    new THREE.PlaneGeometry(14000, 14000),
    new THREE.MeshStandardMaterial({ map: theme.stripes ? TX.grassTexture(theme.ground, 340) : TX.noiseTexture(theme.ground, 26, 256, 340), roughness: 1 }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.05

  // ---- the circuit ----
  const asphalt = add(ribbon(track, 0, 1, HALF, -HALF, { y: 0.03, uvScale: 28, samples: 3000 }), new THREE.MeshStandardMaterial({ map: TX.asphaltTexture(), roughness: 0.86 }))
  asphalt.material.map.wrapS = THREE.ClampToEdgeWrapping
  // a bridge (a circuit that crosses itself): the road is lifted by the ribbons, here are its concrete edge and the piers
  if (track.bridge && !track.bridge.table) {
    const br = track.bridge
    const f0 = br.at - br.half - br.ramp
    const f1 = br.at + br.half + br.ramp
    const concrete = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.95 })
    // the slab: a concrete face under each edge of the road (the walls are lifted with the road, so y is the thickness)
    for (const s of [1, -1]) add(wall(track, f0, f1, s * (HALF + 0.6), -1.3, 0.02, { samples: 900, uvScale: 12 }), concrete)
    // the underside, seen from the road below (both faces drawn, or the bridge would be see-through from underneath)
    const soffit = new THREE.MeshStandardMaterial({ color: '#8b919b', roughness: 0.95, side: THREE.DoubleSide })
    add(ribbon(track, f0, f1, HALF + 0.6, -(HALF + 0.6), { y: -1.3, samples: 900 }), soffit)
    // over the road below, the deck is carried by a blue steel girder along each side (as at the real crossover), with no piers in the road
    const girder = new THREE.MeshStandardMaterial({ color: '#2f6fdc', roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide })
    const g0 = br.at - br.half - 14 / L
    const g1 = br.at + br.half + 14 / L
    for (const s of [1, -1]) add(wall(track, g0, g1, s * (HALF + 0.65), -2.0, 0.5, { samples: 400, uvScale: 12 }), girder)
    add(ribbon(track, g0, g1, HALF + 0.65, -(HALF + 0.65), { y: -2.0, samples: 400 }), girder)
    // piers under the part that is well off the ground
    const pier = new THREE.BoxGeometry(2.2, 1, 2.2).translate(0, 0.5, 0)
    for (let m = -(br.half + br.ramp) * L + 10; m <= (br.half + br.ramp) * L - 10; m += 30) {
      const f = br.at + m / L
      const h = bridgeHeight(br, f)
      if (h < 1.5) continue
      const p = pointAt(track, f)
      for (const s of [1, -1]) {
        const o = s * (HALF - 1.8)
        // never in the road underneath (or its run-off): the deck spans it
        if (!clear(HALF + 6)(p.x + p.nx * o, p.y + p.ny * o, f)) continue
        const mesh = add(pier, concrete, { cast: true })
        mesh.scale.set(1, h - 1.3, 1)
        mesh.position.set(p.x + p.nx * o, 0, p.y + p.ny * o)
        mesh.rotation.y = Math.atan2(-p.dy, p.dx)
      }
    }
  }
  const lineMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.6 })
  for (const s of [1, -1]) add(ribbon(track, 0, 1, s * (HALF - 0.3), s * (HALF - 0.75), { y: 0.05, samples: 3000 }), lineMat)

  // which bits bend (kerbs, gravel, tyre walls go there) and which way
  const bends = []
  let from = null
  const STEPS = 600
  const curv = (f) => {
    const a = pointAt(track, f - 18 / L)
    const b = pointAt(track, f + 18 / L)
    let d = Math.atan2(b.dy, b.dx) - Math.atan2(a.dy, a.dx)
    while (d > Math.PI) d -= 2 * Math.PI
    while (d < -Math.PI) d += 2 * Math.PI
    return d / 36
  }
  for (let i = 0; i <= STEPS; i++) {
    const f = i / STEPS
    const bend = Math.abs(curv(f)) > 0.0075
    if (bend && from === null) from = f
    if ((!bend || i === STEPS) && from !== null) {
      if (f - from > 3 / STEPS) bends.push({ a: from - 0.003, b: f + 0.003, side: curv((from + f) / 2) > 0 ? 1 : -1 })
      from = null
    }
  }

  // run-off: a dark tarmac shoulder along the track; on corners a green painted strip and then the gravel trap
  // (street circuits: a pavement strip by the walls)
  if (!theme.street) {
    const shoulder = new THREE.MeshStandardMaterial({ map: TX.noiseTexture([78, 80, 84], 16, 256, 1), roughness: 0.92 })
    for (const s of [1, -1]) add(ribbon(track, 0, 1, s * HALF, s * (HALF + 1.6), { y: 0.022, samples: 2400, uvScale: 6, keep: clear(HALF + 1) }), shoulder)
    const paint = new THREE.MeshStandardMaterial({ map: TX.noiseTexture([46, 120, 72], 14, 128, 1), roughness: 0.8 })
    const gravel = new THREE.MeshStandardMaterial({ map: TX.gravelTexture(theme.gravel), roughness: 1 })
    for (const bd of bends) {
      const out = -bd.side
      add(ribbon(track, bd.a - 0.002, bd.b + 0.006, out * (HALF + 1.3), out * (HALF + 4.8), { y: 0.024, uvScale: 4, keep: clear(HALF + 2) }), paint)
      add(ribbon(track, bd.a + 0.001, bd.b - 0.001, -out * (HALF + 1.3), -out * (HALF + 3.2), { y: 0.024, uvScale: 4, keep: clear(HALF + 2) }), paint)
      add(ribbon(track, bd.a - 0.004, bd.b + 0.008, out * (HALF + 4.8), out * (HALF + 17), { y: 0.02, keep: clear(HALF + 2) }), gravel)
    }
  } else {
    const pave = new THREE.MeshStandardMaterial({ map: TX.noiseTexture([120, 122, 126], 16, 128, 1), roughness: 0.95 })
    for (const s of [1, -1]) add(ribbon(track, 0, 1, s * HALF, s * (HALF + 7), { y: 0.015, samples: 2000, keep: clear(HALF + 1) }), pave)
  }

  // kerbs
  const red = new THREE.Color('#d61f2c')
  const white = new THREE.Color('#f8fafc')
  const kerbMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })
  for (const bd of bends)
    for (const s of [1, -1])
      add(ribbon(track, bd.a, bd.b, s * (HALF + 1.4), s * (HALF - 0.15), { y: 0.07, colorAt: (f, d) => (Math.floor(d / 2.4) % 2 ? red : white), keep: clear(HALF + 1) }), kerbMat)

  // walls with advertising boards (and catch fences on street circuits); tyre walls behind the gravel
  const boards = TX.boardsTexture()
  const boardMat = new THREE.MeshStandardMaterial({ map: boards, roughness: 0.7, side: THREE.DoubleSide })
  const concrete = new THREE.MeshStandardMaterial({ color: '#c7ccd3', roughness: 0.9, side: THREE.DoubleSide })
  const fenceMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, metalness: 0.6 })
  const pitStartF = -0.012
  const pitEndF = pitD + 0.012
  const inPitZone = (f, s) => s === inside && (f > 1 + pitStartF || f < pitEndF)
  const wallOff = theme.street ? HALF + 2.2 : HALF + 21
  for (const s of [1, -1]) {
    const keep = (x, z, f) => !inPitZone(f, s) && index.dist(x, z, f, 140) > wallOff - 1.5
    // boards read the right way round from the track on both sides
    add(wall(track, 0, 1, s * wallOff, 0, 1.15, { keep, uvScale: 60, flipU: s > 0 }), boardMat, { cast: true })
    add(wall(track, 0, 1, s * (wallOff + 0.3), 0, 0.9, { keep }), concrete)
    if (theme.street) add(wall(track, 0, 1, s * (wallOff + 0.2), 1.15, 4.2, { keep }), fenceMat, { receive: false })
  }
  if (!theme.street) {
    const tyreMat = new THREE.MeshStandardMaterial({ map: TX.tyreWallTexture(), roughness: 0.9, side: THREE.DoubleSide })
    tyreMat.map.repeat.set(1, 1)
    for (const bd of bends) {
      const out = -bd.side
      add(wall(track, bd.a - 0.002, bd.b + 0.006, out * (HALF + 18), 0, 1.3, { keep: (x, z, f) => index.dist(x, z, f, 140) > HALF + 14, uvScale: 4 }), tyreMat, { cast: true })
    }
  }

  // braking boards (300, 200, 100 m) before the big stops
  const prof = track.profile
  const nS = prof.v.length
  const boardGeo = new THREE.PlaneGeometry(1.6, 1.2)
  const boardTex = {}
  const brakeBoard = (label) => {
    if (boardTex[label]) return boardTex[label]
    const c = document.createElement('canvas')
    c.width = 128
    c.height = 96
    const g = c.getContext('2d')
    g.fillStyle = '#f8fafc'
    g.fillRect(0, 0, 128, 96)
    g.fillStyle = '#1d4ed8'
    g.fillRect(6, 6, 116, 84)
    g.fillStyle = '#fff'
    g.font = 'bold 54px "Titillium Web", sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(label, 64, 50)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    boardTex[label] = new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide })
    return boardTex[label]
  }
  for (let i = 0; i < nS; i++) {
    const v = prof.v[i]
    const vNext = prof.v[(i + Math.round(nS * (120 / L))) % nS]
    const before = prof.v[(i - 1 + nS) % nS]
    // the start of a big braking zone: going fast, much slower soon after, and the point where the speed starts to drop
    if (v > 70 && vNext < v - 25 && before <= v + 0.01 && prof.v[(i + 1) % nS] < v) {
      const f = track.cum[i] / L
      const side = curv(f + 160 / L) > 0 ? -1 : 1 // boards on the outside of the coming corner
      for (const [dist, label] of [[0, '300'], [100, '200'], [200, '100']]) {
        const ff = f + (dist - 40) / L
        const p = pointAt(track, ff)
        const off = side * (HALF + 4)
        const x = p.x + p.nx * off
        const z = p.y + p.ny * off
        if (index.dist(x, z, ff, 90) < HALF + 3) continue
        const b = new THREE.Mesh(boardGeo, brakeBoard(label))
        b.position.set(x, 1.4, z)
        b.rotation.y = Math.atan2(-p.dx, -p.dy) // faces the cars coming towards it
        b.castShadow = true
        scene.add(b)
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.8, 0.12), concrete)
        post.position.set(x, 0.4, z)
        scene.add(post)
      }
      i += Math.round(nS * (400 / L)) // skip ahead past this zone
    }
  }

  // ---- start / finish ----
  const sl = pointAt(track, 0)
  const heading = Math.atan2(sl.dy, sl.dx)
  const checker = add(new THREE.PlaneGeometry(TRACK_WIDTH, 2.4), new THREE.MeshStandardMaterial({ map: TX.checkerTexture(), roughness: 0.7 }))
  checker.rotation.set(-Math.PI / 2, 0, -heading + Math.PI / 2)
  checker.position.set(sl.x, 0.07, sl.y)
  // the grid: a staggered box for every car, like the real thing. A white line across the front of each slot,
  // a short line down the outside, and the grid position painted behind it. The pole slot is on the left.
  const gridMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 })
  const across = new THREE.PlaneGeometry(0.22, 3.6)
  const down = new THREE.PlaneGeometry(1.6, 0.22)
  const numTex = (n) => {
    const c = document.createElement('canvas')
    c.width = 128
    c.height = 128
    const g = c.getContext('2d')
    g.fillStyle = '#f8fafc'
    g.font = 'bold 92px "Titillium Web", sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(String(n), 64, 70)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  const numGeo = new THREE.PlaneGeometry(1.5, 1.5)
  for (let i = 0; i < cars.length; i++) {
    const dCar = distanceAt(track, -(i * 0.0016) - 0.0004) // where this car's centre sits on the grid
    const p = pointAt(track, dCar + 3.3 / L) // the front line, just ahead of the car's nose
    const side = (i + 1) % 2 ? 1 : -1
    const heading = Math.atan2(p.dy, p.dx)
    const cx = p.x + p.nx * side * 2.6
    const cz = p.y + p.ny * side * 2.6
    const line = add(across, gridMat)
    line.rotation.set(-Math.PI / 2, 0, -heading)
    line.position.set(cx, 0.045, cz)
    const tick = add(down, gridMat)
    tick.rotation.set(-Math.PI / 2, 0, -heading)
    const ox = side * 1.7
    tick.position.set(cx + p.nx * ox - p.dx * 0.8, 0.045, cz + p.ny * ox - p.dy * 0.8)
    const num = add(numGeo, new THREE.MeshStandardMaterial({ map: numTex(i + 1), transparent: true, roughness: 0.6 }))
    num.rotation.set(-Math.PI / 2, 0, -heading - Math.PI / 2) // upright for the driver lining up behind it
    num.position.set(cx + p.nx * side * 2.6 - p.dx * 1.6, 0.046, cz + p.ny * side * 2.6 - p.dy * 1.6)
  }
  // the start lights gantry
  const gantry = new THREE.Group()
  const steel = new THREE.MeshStandardMaterial({ color: '#2b2f36', metalness: 0.7, roughness: 0.4 })
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.2, TRACK_WIDTH + 4), steel)
  beam.position.y = 7.2
  gantry.add(beam)
  for (const s of [1, -1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7.8, 0.6), steel)
    post.position.set(0, 3.9, s * (HALF + 2))
    post.castShadow = true
    gantry.add(post)
  }
  const lampOff = new THREE.MeshStandardMaterial({ color: '#2a0d0d', roughness: 0.4 })
  const lampOn = new THREE.MeshStandardMaterial({ color: '#ff1a1a', emissive: '#ff0000', emissiveIntensity: 3 })
  const lamps = []
  for (let k = 0; k < 5; k++) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.6, 0.8), steel)
    housing.position.set(-0.6, 7.0, (k - 2) * 1.3)
    gantry.add(housing)
    for (const yy of [6.6, 7.3]) {
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.28, 16), lampOff)
      lamp.position.set(-0.86, yy, (k - 2) * 1.3)
      lamp.rotation.y = -Math.PI / 2
      gantry.add(lamp)
      lamps.push({ mesh: lamp, k })
    }
  }
  const gp = pointAt(track, 8 / L)
  gantry.position.set(gp.x, 0, gp.y)
  gantry.rotation.y = -Math.atan2(gp.dy, gp.dx)
  scene.add(gantry)
  const setLights = (n) => {
    for (const l of lamps) l.mesh.material = l.k < n ? lampOn : lampOff
  }

  // ---- the pits: lane, pit wall, garages in team colours, a control tower ----
  const pitFrom = scene.children.length
  const pitLane = add(
    ribbon(track, 0, pitD, (f) => pitOff(f) + inside * 4.5, (f) => pitOff(f) - inside * 4.5, { y: 0.035, uvScale: 14 }),
    new THREE.MeshStandardMaterial({ map: TX.noiseTexture([82, 84, 90], 16, 128, 1), roughness: 0.85 }),
  )
  pitLane.receiveShadow = true
  const pitWallFrom = 0.016 * (pitD / 0.08)
  add(wall(track, pitWallFrom, pitD - pitWallFrom, inside * (HALF + 8.5), 0, 1.2, { uvScale: 60, flipU: inside > 0 }), boardMat, { cast: true })
  const teams = []
  for (const c of cars) if (!teams.find((t) => t.id === c.teamId)) teams.push({ id: c.teamId, color: c.color, color2: c.color2 })
  const buildingOff = inside * (pitOff(pitD / 2) * inside + (compact ? 12 : 14))
  const pitBuilding = ribbon(track, pitWallFrom * 0.6, pitD - pitWallFrom * 0.6, buildingOff, buildingOff + inside * 14, { y: 9 })
  add(pitBuilding, new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.6 }), { cast: true })
  add(wall(track, pitWallFrom * 0.6, pitD - pitWallFrom * 0.6, buildingOff, 0, 9, { uvScale: 12 }), new THREE.MeshStandardMaterial({ map: TX.windowsTexture('#e5e7eb', '#1e293b'), roughness: 0.6, side: THREE.DoubleSide }))
  add(wall(track, pitWallFrom * 0.6, pitD - pitWallFrom * 0.6, buildingOff + inside * 14, 0, 9), new THREE.MeshStandardMaterial({ color: '#cbd5e1', side: THREE.DoubleSide }))
  // the pit entry lane (from about 330 m before the line) and the exit lane (330 m after the pit lane),
  // alongside the track behind a solid white line, so cars slow down and merge out of the way of the others
  {
    const laneMat = new THREE.MeshStandardMaterial({ map: TX.noiseTexture([82, 84, 90], 16, 128, 1), roughness: 0.85 })
    const sideLineMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 })
    const entryFrom = 1 - 330 / L
    const exitTo = pitD + 330 / L
    for (const [a, b] of [[entryFrom, 1], [pitD - 0.002, exitTo]]) {
      add(ribbon(track, a, b, inside * (HALF + 0.1), inside * (HALF + 4.7), { y: 0.029, uvScale: 14 }), laneMat)
      add(ribbon(track, a + 30 / L, b - 30 / L, inside * (HALF + 0.12), inside * (HALF + 0.42), { y: 0.031 }), sideLineMat)
    }
  }

  // the working lane in front of the garages, with each team's pit box painted on it
  const boxOff = inside * (PIT_LANE_OUTER + 4.5) // the middle of the box area, between the fast lane and the garages
  const apronFrom = pitWallFrom * 0.6
  const apronTo = pitD - pitWallFrom * 0.6
  add(ribbon(track, apronFrom, apronTo, inside * (PIT_LANE_OUTER - 0.2), buildingOff, { y: 0.034, uvScale: 14 }), new THREE.MeshStandardMaterial({ map: TX.noiseTexture([92, 94, 100], 14, 128, 1), roughness: 0.85 }))
  add(ribbon(track, apronFrom, apronTo, inside * (PIT_LANE_OUTER - 0.1), inside * (PIT_LANE_OUTER + 0.2), { y: 0.04 }), lineMat)
  const crews = {}
  const crewBody = new THREE.CapsuleGeometry(0.22, 0.75, 6, 14).translate(0, 0.62, 0)
  const crewHead = new THREE.SphereGeometry(0.17, 18, 12).translate(0, 1.38, 0)
  teams.forEach((t, k) => {
    const f = pitWallFrom + ((k + 0.5) / teams.length) * (pitD - 2 * pitWallFrom)
    // the box: a painted rectangle where the car stops
    const bp = pointAt(track, f)
    const yaw = -Math.atan2(bp.dy, bp.dx)
    const box = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.4), new THREE.MeshStandardMaterial({ color: t.color, transparent: true, opacity: 0.35, roughness: 0.8 }))
    box.rotation.set(-Math.PI / 2, 0, yaw)
    box.position.set(bp.x + bp.nx * boxOff, 0.045, bp.y + bp.ny * boxOff)
    scene.add(box)
    // the pit crew in team kit, waiting in front of the garage
    const suit = new THREE.MeshStandardMaterial({ color: t.color, roughness: 0.6 })
    const lid = new THREE.MeshStandardMaterial({ color: t.color2, roughness: 0.4, metalness: 0.3 })
    const members = []
    const idle = []
    for (let m = 0; m < 10; m++) {
      const person = new THREE.Group()
      const b = new THREE.Mesh(crewBody, suit)
      const h = new THREE.Mesh(crewHead, lid)
      b.castShadow = h.castShadow = true
      person.add(b, h)
      const along = (m - 4.5) * 1.1
      const off = buildingOff - inside * (1.6 + (m % 2) * 0.9)
      const pos = new THREE.Vector3(bp.x + bp.nx * off + bp.dx * along, 0, bp.y + bp.ny * off + bp.dy * along)
      person.position.copy(pos)
      person.rotation.y = yaw + (inside > 0 ? -Math.PI / 2 : Math.PI / 2)
      scene.add(person)
      members.push(person)
      idle.push(pos)
    }
    crews[t.id] = { members, idle, box: { f, x: bp.x + bp.nx * boxOff, z: bp.y + bp.ny * boxOff, dx: bp.dx, dy: bp.dy, nx: bp.nx, ny: bp.ny } }
    const p = pointAt(track, f)
    const door = new THREE.Mesh(new THREE.PlaneGeometry(13, 5.2), new THREE.MeshStandardMaterial({ color: t.color, roughness: 0.5, side: THREE.DoubleSide }))
    const off = buildingOff - inside * 0.05
    door.position.set(p.x + p.nx * off, 2.7, p.y + p.ny * off)
    door.rotation.y = -Math.atan2(p.dy, p.dx)
    scene.add(door)
    const band = new THREE.Mesh(new THREE.PlaneGeometry(13, 1), new THREE.MeshStandardMaterial({ color: t.color2, side: THREE.DoubleSide }))
    band.position.copy(door.position)
    band.position.y = 6.2
    band.rotation.y = door.rotation.y
    scene.add(band)
  })
  const tp = pointAt(track, pitD * 0.5)
  const tower = compact ? new THREE.Object3D() : add(new THREE.CylinderGeometry(5, 6, 26, 8), new THREE.MeshStandardMaterial({ map: TX.windowsTexture('#f1f5f9', '#0f172a'), roughness: 0.5 }), { cast: true })
  const towerOff = buildingOff + inside * 24
  tower.position.set(tp.x + tp.nx * towerOff, 13, tp.y + tp.ny * towerOff)
  const pitObjs = scene.children.slice(pitFrom)
  // the pit lane's own surroundings stay clear of trees and buildings

  // ---- grandstands: across from the pits, and on the outside of the biggest corners ----
  const crowd = new THREE.MeshStandardMaterial({ map: TX.crowdTexture(), roughness: 0.9 })
  const standMat = [new THREE.MeshStandardMaterial({ color: '#334155' }), new THREE.MeshStandardMaterial({ color: '#475569' })]
  const roofMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.6 })
  const placeStand = (f, side, width) => {
    const p = pointAt(track, f)
    const off = side * (wallOff + 6)
    const x = p.x + p.nx * off
    const z = p.y + p.ny * off
    // only where there's room
    for (const [dx, dz] of [[0, 0], [p.dx * width * 0.5, p.dy * width * 0.5], [-p.dx * width * 0.5, -p.dy * width * 0.5]]) if (index.dist(x + dx + p.nx * side * 12, z + dz + p.ny * side * 12, null) < wallOff + 4) return false
    const g = new THREE.Group()
    for (let r = 0; r < 7; r++) {
      const row = new THREE.Mesh(new THREE.BoxGeometry(width, 1.5, 2.6), standMat[r % 2])
      row.position.set(0, 0.75 + r * 1.5, r * 2.6)
      row.castShadow = row.receiveShadow = true
      g.add(row)
      const people = new THREE.Mesh(new THREE.PlaneGeometry(width - 1, 1.2), crowd)
      people.position.set(0, 2 + r * 1.5, r * 2.6 - 1.05)
      people.rotation.y = Math.PI
      g.add(people)
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 4, 0.5, 22), roofMat)
    roof.position.set(0, 15, 8)
    roof.castShadow = true
    g.add(roof)
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 15, 0.5), steel)
      post.position.set((s * width) / 2, 7.5, 18)
      g.add(post)
    }
    g.position.set(x, 0, z)
    // the stand faces the track: its local -z (the front row) points towards the track
    g.rotation.y = Math.atan2(p.nx * side, p.ny * side)
    g.userData.scenery = true
    scene.add(g)
    return true
  }
  placeStand(pitD * 0.45, -inside, 120)
  const bigBends = [...bends].sort((a, b) => b.b - b.a - (a.b - a.a)).slice(0, 6)
  let stands = 0
  for (const bd of bigBends) if (stands < 4 && placeStand((bd.a + bd.b) / 2, -bd.side, 70)) stands++

  // ---- water: a lake inside the grounds, or the sea along one side ----
  const waterMat = new THREE.MeshStandardMaterial({ map: TX.waterTexture(theme.night ? [14, 30, 52] : [40, 104, 148]), roughness: 0.15, metalness: 0.3 })
  waterMat.map.repeat.set(30, 30)
  const inWater = []
  if (theme.water === 'sea') {
    const sea = add(new THREE.PlaneGeometry(14000, 14000), waterMat)
    sea.rotation.x = -Math.PI / 2
    const edge = box.maxZ + 140
    sea.position.set(cx, -0.02, edge + 7000)
    const beach = add(new THREE.PlaneGeometry(14000, 60), new THREE.MeshStandardMaterial({ map: TX.noiseTexture([222, 204, 160], 20, 128, 60), roughness: 1 }))
    beach.rotation.x = -Math.PI / 2
    beach.position.set(cx, -0.03, edge - 20)
    inWater.push((x, z) => z > edge - 10)
  } else if (theme.water === 'lake') {
    for (let tries = 0; tries < 300; tries++) {
      const x = rand(box.minX - 400, box.maxX + 400)
      const z = rand(box.minZ - 400, box.maxZ + 400)
      if (!awayFromTrack(x, z, 260)) continue
      const r = rand(140, 260)
      const lake = add(new THREE.CircleGeometry(r, 40), waterMat)
      lake.rotation.x = -Math.PI / 2
      lake.position.set(x, -0.02, z)
      lake.scale.set(1.4, 1, 1)
      inWater.push((px, pz) => ((px - x) / 1.4) ** 2 + (pz - z) ** 2 < (r + 10) ** 2)
      break
    }
  }
  const wet = (x, z) => inWater.some((fn) => fn(x, z))
  // keep trees and buildings off the pit lane and garages
  const pitSpots = []
  for (let f = -0.01; f <= pitD + 0.01; f += 15 / L) {
    const p = pointAt(track, f)
    const off = inside * (pitOffset + 14)
    pitSpots.push([p.x + p.nx * off, p.y + p.ny * off])
  }
  const nearPits = (x, z) => pitSpots.some(([px, pz]) => Math.hypot(px - x, pz - z) < 36)

  // ---- buildings (street circuits and marinas) ----
  if (theme.buildings) {
    const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    const mat = new THREE.MeshStandardMaterial({
      map: TX.windowsTexture(theme.night ? '#1f2937' : '#e2e8f0', theme.night ? '#0b1020' : '#334155'),
      roughness: 0.7,
      emissive: theme.night ? '#ffffff' : '#000000',
      emissiveMap: theme.night ? TX.windowsTexture('#000000', '#000000') : null,
      emissiveIntensity: theme.night ? 0.6 : 0,
    })
    if (theme.night) {
      // lit windows glow at night
      const c = document.createElement('canvas')
      c.width = c.height = 128
      const g = c.getContext('2d')
      g.fillStyle = '#000'
      g.fillRect(0, 0, 128, 128)
      for (let y = 6; y < 128; y += 16) for (let x = 6; x < 128; x += 14) if (Math.random() < 0.45) {
        g.fillStyle = Math.random() < 0.5 ? '#fde68a' : '#bfdbfe'
        g.fillRect(x, y, 8, 9)
      }
      mat.emissiveMap = new THREE.CanvasTexture(c)
      mat.emissiveMap.colorSpace = THREE.SRGBColorSpace
    }
    const inst = new THREE.InstancedMesh(geo, mat, theme.buildings)
    const tints = ['#ffffff', '#fef3c7', '#e0f2fe', '#fae8ff', '#f1f5f9', '#fde68a', '#d1fae5']
    const m4 = new THREE.Matrix4()
    let placed = 0
    for (let tries = 0; tries < theme.buildings * 30 && placed < theme.buildings; tries++) {
      const f = Math.random()
      const p = pointAt(track, f)
      const side = Math.random() < 0.5 ? 1 : -1
      const w = rand(14, 40)
      const d = rand(14, 34)
      const off = side * (wallOff + 8 + d / 2 + rand(0, 60))
      const x = p.x + p.nx * off
      const z = p.y + p.ny * off
      if (!awayFromTrack(x, z, Math.hypot(w, d) / 2 + wallOff + 7) || wet(x, z) || nearPits(x, z)) continue
      const h = rand(10, theme.night ? 90 : 60)
      m4.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.atan2(p.dy, p.dx), 0)), new THREE.Vector3(w, h, d))
      inst.setMatrixAt(placed, m4)
      inst.setColorAt(placed, new THREE.Color(tints[placed % tints.length]))
      placed++
    }
    inst.count = placed
    inst.castShadow = true
    inst.receiveShadow = true
    scene.add(inst)
  }

  // night: floodlights along the track
  if (theme.night) {
    const poleGeo = new THREE.CylinderGeometry(0.15, 0.2, 12, 6).translate(0, 6, 0)
    const headGeo = new THREE.BoxGeometry(1.6, 0.4, 0.8).translate(0, 12, 0)
    const n = Math.round(L / 45)
    const poles = new THREE.InstancedMesh(poleGeo, steel, n)
    const heads = new THREE.InstancedMesh(headGeo, new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff7e0', emissiveIntensity: 2 }), n)
    const m4 = new THREE.Matrix4()
    let k = 0
    for (let i = 0; i < n; i++) {
      const f = i / n
      const p = pointAt(track, f)
      const s = i % 2 ? 1 : -1
      const off = s * (wallOff + 1.2)
      const x = p.x + p.nx * off
      const z = p.y + p.ny * off
      if (index.dist(x, z, f, 140) < wallOff) continue
      m4.makeRotationY(-Math.atan2(p.dy, p.dx)).setPosition(x, 0, z)
      poles.setMatrixAt(k, m4)
      heads.setMatrixAt(k, m4)
      k++
    }
    poles.count = heads.count = k
    scene.add(poles, heads)
  }

  // ---- trees and rocks ----
  const shapes = treeShapes()
  const kinds = {}
  for (const [kind, colors, weight] of theme.trees) kinds[kind] = { colors, weight, spots: [] }
  const R = span * 0.5 + 700
  for (let tries = 0; tries < theme.treeCount * 8 && Object.values(kinds).reduce((a, k) => a + k.spots.length, 0) < theme.treeCount; tries++) {
    // more trees near the track (where the cameras are), fewer far away
    const near = Math.random() < 0.6
    let x
    let z
    if (near) {
      const p = pointAt(track, Math.random())
      const off = (Math.random() < 0.5 ? 1 : -1) * (wallOff + (theme.street ? rand(14, 140) : rand(30, 170)))
      x = p.x + p.nx * off
      z = p.y + p.ny * off
    } else {
      const a = Math.random() * Math.PI * 2
      const r = Math.sqrt(Math.random()) * R
      x = cx + Math.cos(a) * r
      z = cz + Math.sin(a) * r
    }
    // well back from the track on permanent circuits (and so never in front of the TV cameras)
    if (!awayFromTrack(x, z, wallOff + (theme.street ? 10 : 26)) || wet(x, z) || nearPits(x, z)) continue
    const [kind] = pickW(theme.trees)
    kinds[kind].spots.push([x, z, rand(0.7, 1.4), Math.random() * Math.PI * 2])
  }
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  for (const [kind, k] of Object.entries(kinds)) {
    if (!k.spots.length) continue
    const [trunkGeo, crownGeo] = shapes[kind]
    const crown = new THREE.InstancedMesh(crownGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 }), k.spots.length)
    const trunk = trunkGeo ? new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: kind === 'palm' ? '#8b6b4a' : '#5b4030', roughness: 1 }), k.spots.length) : null
    k.spots.forEach(([x, z, s, r], i) => {
      q.setFromEuler(new THREE.Euler(0, r, 0))
      m4.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s * rand(0.85, 1.2), s))
      crown.setMatrixAt(i, m4)
      crown.setColorAt(i, new THREE.Color(k.colors[i % k.colors.length]).offsetHSL(0, 0, rand(-0.04, 0.04)))
      trunk?.setMatrixAt(i, m4)
    })
    crown.castShadow = true
    scene.add(crown)
    if (trunk) scene.add(trunk)
  }

  // ---- the far distance: hills, mountains, dunes or a skyline ----
  const far = Math.max(R + 600, 2600)
  if (theme.backdrop === 'skyline') {
    const n = 90
    const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    const inst = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: theme.night ? '#1e2638' : '#9fb0c4', roughness: 0.9, emissive: theme.night ? '#fde68a' : '#000', emissiveIntensity: theme.night ? 0.08 : 0 }), n)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.02, 0.02)
      const r = far + rand(0, 500)
      m4.compose(new THREE.Vector3(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r), new THREE.Quaternion(), new THREE.Vector3(rand(60, 140), rand(60, 320), rand(60, 140)))
      inst.setMatrixAt(i, m4)
    }
    scene.add(inst)
  } else if (theme.backdrop) {
    const n = theme.backdrop === 'mountains' ? 46 : 60
    const geo = theme.backdrop === 'mountains' ? new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0) : new THREE.SphereGeometry(1, 12, 8)
    const inst = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: theme.backdropColor, roughness: 1, flatShading: true }), n)
    const snow = theme.backdrop === 'mountains' ? new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.8, flatShading: true }), n) : null
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.04, 0.04)
      const r = far + rand(0, 900)
      const x = cx + Math.cos(a) * r
      const z = cz + Math.sin(a) * r
      if (wet(x, z)) {
        snow?.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0))
        inst.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0))
        continue
      }
      if (theme.backdrop === 'mountains') {
        const w = rand(380, 800)
        const h = rand(320, 750)
        m4.compose(new THREE.Vector3(x, -10, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rand(0, 6), 0)), new THREE.Vector3(w, h, w))
        inst.setMatrixAt(i, m4)
        m4.compose(new THREE.Vector3(x, -10 + h * 0.7, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rand(0, 6), 0)), new THREE.Vector3(w * 0.31, h * 0.31, w * 0.31))
        snow.setMatrixAt(i, m4)
      } else {
        const w = rand(300, 700)
        const h = theme.backdrop === 'dunes' ? rand(40, 110) : rand(90, 220)
        m4.compose(new THREE.Vector3(x, -h * 0.15, z), new THREE.Quaternion(), new THREE.Vector3(w, h, w * rand(0.6, 1)))
        inst.setMatrixAt(i, m4)
      }
    }
    scene.add(inst)
    if (snow) scene.add(snow)
  }

  return { setLights, bends, wallOff, crews, boxOff, sky, asphalt, pitObjs }
}
