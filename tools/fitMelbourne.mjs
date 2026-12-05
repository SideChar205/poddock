// Finds how the game's Melbourne outline sits on the model's road (public/models/melbourne.glb): the road is the thin gap in the ground mesh
// (Object_99). Prints the best rotation / flip / shift. node tools/fitMelbourne.mjs
import fs from 'fs'
import * as THREE from 'three'
import { SEASON_TRACKS } from '../src/game/tracks.js'
import { buildTrack } from '../src/game/geometry.js'
const b = fs.readFileSync('public/models/melbourne.glb'); const jl = b.readUInt32LE(12); const j = JSON.parse(b.slice(20, 20 + jl).toString()); const bin = b.slice(20 + jl + 8)
const nodeM = (n) => { const m = new THREE.Matrix4(); if (n.matrix) m.fromArray(n.matrix); else m.compose(new THREE.Vector3(...(n.translation ?? [0, 0, 0])), new THREE.Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(n.scale ?? [1, 1, 1]))); return m }
const X0 = -1000, X1 = 1300, Z0 = -1300, Z1 = 1300, R = 2 // metres per pixel
const W = (X1 - X0) / R, H = (Z1 - Z0) / R
const cover = new Uint8Array(W * H)
const walk = (i, parent) => { const n = j.nodes[i]; const m = parent.clone().multiply(nodeM(n))
  if (n.name === 'Object_99' && n.mesh !== undefined) for (const p of j.meshes[n.mesh].primitives) {
    const A = j.accessors[p.attributes.POSITION], I = j.accessors[p.indices]; const bv = j.bufferViews[A.bufferView]; const st = bv.byteStride || 12; const o0 = (bv.byteOffset || 0) + (A.byteOffset || 0)
    const ib = j.bufferViews[I.bufferView]; const io = (ib.byteOffset || 0) + (I.byteOffset || 0)
    const idx = (k) => I.componentType === 5125 ? bin.readUInt32LE(io + k * 4) : bin.readUInt16LE(io + k * 2)
    const pos = (k) => { const v = new THREE.Vector3(bin.readFloatLE(o0 + k * st), bin.readFloatLE(o0 + k * st + 4), bin.readFloatLE(o0 + k * st + 8)).applyMatrix4(m); return [(v.x - X0) / R, (v.z - Z0) / R] }
    for (let k = 0; k < I.count; k += 3) { const P = [pos(idx(k)), pos(idx(k + 1)), pos(idx(k + 2))]; const [a, b2, c] = P
      const d = (b2[1] - c[1]) * (a[0] - c[0]) + (c[0] - b2[0]) * (a[1] - c[1]); if (Math.abs(d) < 1e-9) continue
      for (let y = Math.max(0, Math.floor(Math.min(a[1], b2[1], c[1]))); y <= Math.min(H - 1, Math.ceil(Math.max(a[1], b2[1], c[1]))); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b2[0], c[0]))); x <= Math.min(W - 1, Math.ceil(Math.max(a[0], b2[0], c[0]))); x++) { const u = ((b2[1] - c[1]) * (x - c[0]) + (c[0] - b2[0]) * (y - c[1])) / d, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d; if (u >= 0 && v >= 0 && u + v <= 1) cover[y * W + x] = 1 } }
  }
  ;(n.children || []).forEach((c) => walk(c, m)) }
j.scenes[0].nodes.forEach((i) => walk(i, new THREE.Matrix4()))
// distance (pixels) from every uncovered pixel to the nearest covered one: road gaps are thin (small distance), the lake is wide
const INF = 1e9
const dist = new Float32Array(W * H)
for (let i = 0; i < W * H; i++) dist[i] = cover[i] ? 0 : INF
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (x > 0) dist[i] = Math.min(dist[i], dist[i - 1] + 1); if (y > 0) dist[i] = Math.min(dist[i], dist[i - W] + 1) }
for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (x < W - 1) dist[i] = Math.min(dist[i], dist[i + 1] + 1); if (y < H - 1) dist[i] = Math.min(dist[i], dist[i + W] + 1) }
const road = new Uint8Array(W * H)
let nroad = 0
for (let i = 0; i < W * H; i++) if (!cover[i] && dist[i] <= 9) { road[i] = 1; nroad++ } // gap no wider than ~36 m
console.log('road pixels', nroad)
// chamfer distance to the road mask
const dr = new Float32Array(W * H); for (let i = 0; i < W * H; i++) dr[i] = road[i] ? 0 : INF
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (x > 0) dr[i] = Math.min(dr[i], dr[i - 1] + 1); if (y > 0) dr[i] = Math.min(dr[i], dr[i - W] + 1) }
for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (x < W - 1) dr[i] = Math.min(dr[i], dr[i + 1] + 1); if (y < H - 1) dr[i] = Math.min(dr[i], dr[i + W] + 1) }
fs.writeFileSync('tools/_roadmask.json', JSON.stringify({ W, H, R, X0, Z0 }))
fs.writeFileSync('tools/_dr.bin', Buffer.from(dr.buffer))
// the game's Melbourne outline in metres, centred
const t = SEASON_TRACKS.find((x) => x.id === 'au-1996')
const raw = buildTrack(t.points, t.length, 3000)
const P = raw.pts.filter((_, i) => i % 40 === 0)
const cx = P.reduce((s, p) => s + p[0], 0) / P.length, cz = P.reduce((s, p) => s + p[1], 0) / P.length
const Q = P.map((p) => [p[0] - cx, p[1] - cz])
// road centroid
let mx = 0, mz = 0, nn = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (road[y * W + x]) { mx += x; mz += y; nn++ }
mx = mx / nn * R + X0; mz = mz / nn * R + Z0
console.log('outline pts', Q.length, 'road centroid', mx.toFixed(0), mz.toFixed(0))
const score = (th, flip, s, tx, tz) => { const ds = []; const c = Math.cos(th), sn = Math.sin(th); for (const q of Q) { const x0 = flip * q[0] * s, z0 = q[1] * s; const X = x0 * c - z0 * sn + tx, Z = x0 * sn + z0 * c + tz; const px = Math.round((X - X0) / R), pz = Math.round((Z - Z0) / R); ds.push(px < 0 || pz < 0 || px >= W || pz >= H ? 200 : Math.min(60, dr[pz * W + px])) } ds.sort((a, b) => a - b); const m = Math.floor(ds.length * 0.7); let sum = 0; for (let i = 0; i < m; i++) sum += ds[i]; return sum / m }
let best = { v: 1e9 }
for (const flip of [1, -1]) for (let a = 0; a < 720; a++) { const th = a * Math.PI / 360; for (let dx = -300; dx <= 300; dx += 20) for (let dz = -300; dz <= 300; dz += 20) { const v = score(th, flip, 1, mx + dx, mz + dz); if (v < best.v) best = { v, th, flip, tx: mx + dx, tz: mz + dz, s: 1 } } }
console.log('coarse', JSON.stringify(best))
for (let it = 0; it < 4; it++) { const step = [8, 4, 2, 1][it]; for (let k = 0; k < 400; k++) { const c = { ...best, th: best.th + (Math.random() - 0.5) * 0.02 * step, s: best.s + (Math.random() - 0.5) * 0.004 * step, tx: best.tx + (Math.random() - 0.5) * step * 2, tz: best.tz + (Math.random() - 0.5) * step * 2 }; c.v = score(c.th, c.flip, c.s, c.tx, c.tz); if (c.v < best.v) best = c } }
console.log('fit', JSON.stringify(best), 'mean px off', best.v.toFixed(2), '=', (best.v * R).toFixed(1), 'm')
fs.writeFileSync('tools/_fit.json', JSON.stringify({ best, cx, cz }))
