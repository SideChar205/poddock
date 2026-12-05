// Refines the Suzuka v2 racing line against the 3D model's asphalt (public/models/suzuka.glb, local test): moves each point to the middle
// of the asphalt (Object_74) and reads the road's height from its surface (a ray straight down through its triangles), then writes
// src/game/suzukaV2Data.js. Run from the repo root: node tools/refineSuzukaV2.mjs
import fs from 'fs'
import * as THREE from 'three'
import { buildTrack } from '../src/game/geometry.js'
import { SUZUKA_V2 as OLD } from '../src/game/suzukaV2Data.js'

const ASPHALT = 'Object_74' // the road the line is centred on
const SURFACE = new Set([ASPHALT, 'Object_69', 'Object_67', 'Object_15', 'Object_119', 'Object_121']) // every piece that carries cars: the heights come from all of them
const T = { rotY: 0.68366, scale: 1.0111, x: -23.6, y: -10.65, z: 69.5 } // where the model sits (before the lap is centred)
const b = fs.readFileSync('public/models/suzuka.glb')
const jl = b.readUInt32LE(12)
const j = JSON.parse(b.slice(20, 20 + jl).toString())
const bin = b.slice(20 + jl + 8)
const nodeM = (n) => { const m = new THREE.Matrix4(); if (n.matrix) m.fromArray(n.matrix); else m.compose(new THREE.Vector3(...(n.translation ?? [0, 0, 0])), new THREE.Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(n.scale ?? [1, 1, 1]))); return m }
const root = new THREE.Matrix4().compose(new THREE.Vector3(T.x, T.y, T.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, T.rotY, 0)), new THREE.Vector3(T.scale, T.scale, T.scale))
const verts = []
const tris = []
const read = (a, k) => { const bv = j.bufferViews[a.bufferView]; const off = (bv.byteOffset || 0) + (a.byteOffset || 0); return a.componentType === 5125 ? bin.readUInt32LE(off + k * 4) : bin.readUInt16LE(off + k * 2) }
const walk = (i, parent) => {
  const n = j.nodes[i]
  const m = parent.clone().multiply(nodeM(n))
  if (SURFACE.has(n.name) && n.mesh !== undefined) {
    for (const p of j.meshes[n.mesh].primitives) {
      const a = j.accessors[p.attributes.POSITION]
      const bv = j.bufferViews[a.bufferView]
      const st = bv.byteStride || 12
      const off = (bv.byteOffset || 0) + (a.byteOffset || 0)
      const base = verts.length
      for (let k = 0; k < a.count; k++) {
        const v = new THREE.Vector3(bin.readFloatLE(off + k * st), bin.readFloatLE(off + k * st + 4), bin.readFloatLE(off + k * st + 8)).applyMatrix4(m)
        v.a = n.name === ASPHALT // only the asphalt itself centres the line
        verts.push(v)
      }
      const ia = j.accessors[p.indices]
      for (let k = 0; k < ia.count; k += 3) tris.push([base + read(ia, k), base + read(ia, k + 1), base + read(ia, k + 2)])
    }
  }
  ;(n.children || []).forEach((c) => walk(c, m))
}
j.scenes[0].nodes.forEach((i) => walk(i, root))
console.log('asphalt verts', verts.length, 'triangles', tris.length)
// a grid of the triangles, for finding the surface under a point
const CELL = 20
const grid = new Map()
const key = (x, z) => Math.floor(x / CELL) + ',' + Math.floor(z / CELL)
tris.forEach((t, ti) => {
  const xs = t.map((i) => verts[i].x), zs = t.map((i) => verts[i].z)
  for (let cx = Math.floor(Math.min(...xs) / CELL); cx <= Math.floor(Math.max(...xs) / CELL); cx++) for (let cz = Math.floor(Math.min(...zs) / CELL); cz <= Math.floor(Math.max(...zs) / CELL); cz++) {
    const k = cx + ',' + cz
    if (!grid.has(k)) grid.set(k, [])
    grid.get(k).push(ti)
  }
})
// every height at which the asphalt is under (x, z) (more than one where the road crosses over itself)
function hits(x, z) {
  const out = []
  for (const ti of grid.get(key(x, z)) ?? []) {
    const [a, b2, c] = tris[ti].map((i) => verts[i])
    const d = (b2.z - c.z) * (a.x - c.x) + (c.x - b2.x) * (a.z - c.z)
    if (Math.abs(d) < 1e-9) continue
    const u = ((b2.z - c.z) * (x - c.x) + (c.x - b2.x) * (z - c.z)) / d
    const v = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / d
    if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue
    out.push(u * a.y + v * b2.y + (1 - u - v) * c.y)
  }
  return out
}
// seed: the old line, with a point halfway between each pair (a point every 6 m)
let P = []
for (let i = 0; i < OLD.pts.length; i++) {
  const a = OLD.pts[i], c = OLD.pts[(i + 1) % OLD.pts.length]
  const ha = OLD.heights[i], hc = OLD.heights[(i + 1) % OLD.pts.length]
  P.push({ x: a[0], z: a[1], y: ha }, { x: (a[0] + c[0]) / 2, z: (a[1] + c[1]) / 2, y: (ha + hc) / 2 })
}
let M = P.length
for (let pass = 0; pass < 6; pass++) {
  const Q = P.map((p, i) => {
    const a = P[(i - 1 + M) % M], c = P[(i + 1) % M]
    let tx = c.x - a.x, tz = c.z - a.z
    const l = Math.hypot(tx, tz); tx /= l; tz /= l
    const nx = -tz, nz = tx
    let lo = 1e9, hi = -1e9, n = 0
    for (const v of verts) {
      if (!v.a) continue
      const dx = v.x - p.x, dz = v.z - p.z
      if (Math.abs(dx) > 25 || Math.abs(dz) > 25) continue
      const al = dx * tx + dz * tz, pe = dx * nx + dz * nz
      if (Math.abs(al) > 5 || Math.abs(pe) > 10 || Math.abs(v.y - p.y) > 2) continue
      lo = Math.min(lo, pe); hi = Math.max(hi, pe); n++
    }
    if (n < 3) return { ...p, miss: true }
    const mid = (lo + hi) / 2
    return { x: p.x + nx * mid, z: p.z + nz * mid, y: p.y, half: (hi - lo) / 2 }
  })
  // smooth, so a point never jumps sideways
  P = Q.map((p, i) => { let x = 0, z = 0; for (let k = -2; k <= 2; k++) { const q = Q[(i + k + M) % M]; x += q.x; z += q.z } return { x: x / 5, z: z / 5, y: p.y, half: p.half } })
}
// heights from the surface: every point's own hits first (the middle, or a little to the side if the middle falls in a gap);
// a point with several hits (the crossover) takes the one nearest the road before it, a point with none is filled in from its neighbours
const near = P.map((p, i) => {
  const a = P[(i - 1 + M) % M], c = P[(i + 1) % M]
  let tx = c.x - a.x, tz = c.z - a.z
  const l = Math.hypot(tx, tz); tx /= l; tz /= l
  for (const side of [0, 1.2, -1.2, 2.4, -2.4]) {
    const h = hits(p.x - tz * side, p.z + tx * side)
    if (h.length) return h
  }
  return []
})
let H = new Array(M).fill(null)
let ref = null
let gap = 0 // points since the last accepted height: the road may fall further across a gap
// start from a point with exactly one hit
const s0 = near.findIndex((h) => h.length === 1)
for (let k = 0; k < M; k++) {
  const i = (s0 + k) % M
  const h = near[i]
  if (!h.length) { gap++; continue }
  const y = ref === null ? h[0] : h.reduce((best, v) => (Math.abs(v - ref) < Math.abs(best - ref) ? v : best))
  if (ref === null || Math.abs(y - ref) < 2.5 + 0.3 * gap) { H[i] = y; ref = y; gap = 0 } else gap++
}
for (let i = 0; i < M; i++) if (H[i] === null) {
  let k = 1; while (H[(i - k + M) % M] === null) k++
  let m = 1; while (H[(i + m) % M] === null) m++
  const A = H[(i - k + M) % M], B = H[(i + m) % M]
  H[i] = A + (B - A) * (k / (k + m))
}
console.log('missing', near.filter((h) => !h.length).length, 'crossover points', near.filter((h) => h.length > 1).length)
const halves = P.map((p) => p.half).filter((v) => v).sort((a, b) => a - b)
console.log('half width p10/p50/p90', halves[Math.floor(halves.length * 0.1)].toFixed(2), halves[halves.length >> 1].toFixed(2), halves[Math.floor(halves.length * 0.9)].toFixed(2))
// keep a point about every 6 m (the seed gets a point halfway between each pair, so every run would double them)
let total = 0
for (let i = 0; i < M; i++) total += Math.hypot(P[(i + 1) % M].x - P[i].x, P[(i + 1) % M].z - P[i].z)
const step = Math.max(1, Math.round(6 / (total / M)))
const keep = P.map((_, i) => i).filter((i) => i % step === 0)
const Pk = keep.map((i) => P[i])
const Hk = keep.map((i) => H[i])
let L = 0
const pts = Pk.map((p) => [p.x, p.z])
// the traced middle zigzags a little from one point to the next (the mesh's edges are ragged), which makes a car twitch: smooth it (a gentle blur
// over about 10 m; a corner's line moves in by a metre or so at most)
for (let pass = 0; pass < 6; pass++) {
  const q = pts.map((p, i) => { const u = pts[(i - 1 + pts.length) % pts.length], c = pts[(i + 1) % pts.length]; return [(u[0] + 2 * p[0] + c[0]) / 4, (u[1] + 2 * p[1] + c[1]) / 4] })
  q.forEach((v, i) => (pts[i] = v))
}
for (let i = 0; i < pts.length; i++) { const a = pts[i], c = pts[(i + 1) % pts.length]; L += Math.hypot(c[0] - a[0], c[1] - a[1]) }
const raw = buildTrack(pts, L, 3000)
const sh = [pts[0][0] - raw.pts[0][0], pts[0][1] - raw.pts[0][1]]
const r = (v) => +v.toFixed(2)
// heights: a little smoothing only (the surface is exact; the lap's own spline moves a point a few cm)
const K = Hk.length
const Hs = Hk.map((_, i) => (Hk[(i - 1 + K) % K] + Hk[i] * 2 + Hk[(i + 1) % K]) / 4)
fs.writeFileSync('src/game/suzukaV2Data.js', `// Suzuka version 2 (local test): the 3D model's own road, from the model file public/models/suzuka.glb (a point every 6 m, in metres, the model
// placed with rotY 0.68366 and scale 1.0111): the middle of its asphalt, and the height of the surface there. \`shift\` is where the model
// sits (x, z) so the road lines up with the lap once the game centres it on 0, 0; \`half\` is half the asphalt's width.
// Made by tools/refineSuzukaV2.mjs.
export const SUZUKA_V2 = ${JSON.stringify({ length: r(L), shift: sh.map(r), half: r(halves[halves.length >> 1]), pts: pts.map((p) => p.map(r)), heights: Hs.map(r) })}\n`)
console.log('length', L.toFixed(0), 'points', M, 'shift', sh.map(r), 'y', Math.min(...Hs).toFixed(1), Math.max(...Hs).toFixed(1))
