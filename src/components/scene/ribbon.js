// Strips and walls that follow the track, and quick "how close is the track?" checks.
import * as THREE from 'three'
import { pointAt } from '../../game/geometry.js'
import { bridgeHeight } from '../../game/elevation.js'

export const TRACK_WIDTH = 14

// A flat strip along the track, from `off1` to `off2` metres sideways, between two lap fractions.
// opts.keep(x, z, f) can drop pieces (for example where the strip would run over another part of the circuit).
export function ribbon(track, f0, f1, off1, off2, opts = {}) {
  const per = opts.samples ?? 1600
  const n = Math.max(2, Math.round((f1 - f0) * per))
  const pos = []
  const uv = []
  const col = []
  const idx = []
  const ok = []
  const tan = []
  let dist = 0
  let prev = null
  const y = opts.y ?? 0
  for (let i = 0; i <= n; i++) {
    const f = f0 + ((f1 - f0) * i) / n
    const p = pointAt(track, f)
    if (prev) dist += Math.hypot(p.x - prev.x, p.y - prev.y)
    prev = p
    const o1 = typeof off1 === 'function' ? off1(f) : off1
    const o2 = typeof off2 === 'function' ? off2(f) : off2
    const a = [p.x + p.nx * o1, p.y + p.ny * o1]
    const b = [p.x + p.nx * o2, p.y + p.ny * o2]
    const hy = y + bridgeHeight(track.bridge, f)
    pos.push(a[0], hy, a[1], b[0], hy, b[1])
    uv.push(0, dist / (opts.uvScale ?? 10), 1, dist / (opts.uvScale ?? 10))
    if (opts.colorAt) {
      const c = opts.colorAt(f, dist)
      col.push(c.r, c.g, c.b, c.r, c.g, c.b)
    }
    ok.push(!opts.keep || (opts.keep(a[0], a[1], f) && opts.keep(b[0], b[1], f)))
    tan.push([p.dx, p.dy])
  }
  // on the inside of a tight corner an edge far from the centre line runs backwards (the strip would fold over
  // itself into long spikes): leave those pieces out
  const runsForward = (i, k) => {
    const ax = pos[i * 6 + k * 3]
    const az = pos[i * 6 + k * 3 + 2]
    const bx = pos[(i + 1) * 6 + k * 3]
    const bz = pos[(i + 1) * 6 + k * 3 + 2]
    const ex = bx - ax
    const ez = bz - az
    const len = Math.hypot(ex, ez)
    if (len < 1e-6) return true
    const [tx, tz] = tan[i]
    return (ex * tx + ez * tz) / len > 0.3 && len < step * 4 + 1.5
  }
  const step = ((f1 - f0) * track.length) / n
  for (let i = 0; i < n; i++) {
    if (!ok[i] || !ok[i + 1] || !runsForward(i, 0) || !runsForward(i, 1)) continue
    const a = i * 2
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  if (opts.colorAt) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.setIndex(idx)
  // face up whichever way round it was built
  if (idx.length) {
    const ax = pos[3] - pos[0]
    const az = pos[5] - pos[2]
    const bx = pos[6] - pos[0]
    const bz = pos[8] - pos[2]
    if (az * bx - ax * bz < 0) {
      for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]
      geo.setIndex(idx)
    }
  }
  geo.computeVertexNormals()
  return geo
}

// An upright wall along the track at `off` metres sideways, from height y0 to y1 (both faces drawn).
export function wall(track, f0, f1, off, y0, y1, opts = {}) {
  const per = opts.samples ?? 1600
  const n = Math.max(2, Math.round((f1 - f0) * per))
  const pos = []
  const uv = []
  const idx = []
  const ok = []
  const tan = []
  let dist = 0
  let prev = null
  for (let i = 0; i <= n; i++) {
    const f = f0 + ((f1 - f0) * i) / n
    const p = pointAt(track, f)
    if (prev) dist += Math.hypot(p.x - prev.x, p.y - prev.y)
    prev = p
    const o = typeof off === 'function' ? off(f) : off
    const x = p.x + p.nx * o
    const z = p.y + p.ny * o
    const hb = bridgeHeight(track.bridge, f)
    pos.push(x, y0 + hb, z, x, y1 + hb, z)
    const u = ((opts.flipU ? -1 : 1) * dist) / (opts.uvScale ?? 40)
    uv.push(u, 0, u, 1)
    ok.push(!opts.keep || opts.keep(x, z, f))
    tan.push([p.dx, p.dy])
  }
  const wstep = ((f1 - f0) * track.length) / n
  for (let i = 0; i < n; i++) {
    if (!ok[i] || !ok[i + 1]) continue
    // skip pieces that run backwards (the inside of a corner tighter than the wall's distance from the track)
    const ex = pos[(i + 1) * 6] - pos[i * 6]
    const ez = pos[(i + 1) * 6 + 2] - pos[i * 6 + 2]
    const len = Math.hypot(ex, ez)
    if (len > 1e-6 && ((ex * tan[i][0] + ez * tan[i][1]) / len < 0.3 || len > wstep * 4 + 1.5)) continue
    const a = i * 2
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

// A grid of the track's sample points, to ask "how far is the nearest bit of track?" quickly.
export function trackIndex(track, cell = 40) {
  const grid = new Map()
  const n = track.pts.length
  track.pts.forEach((p, i) => {
    const k = `${Math.floor(p[0] / cell)},${Math.floor(p[1] / cell)}`
    if (!grid.has(k)) grid.set(k, [])
    grid.get(k).push(i)
  })
  const L = track.length
  // distance to the centre line of the track, ignoring the part within `skip` metres (along the lap) of fraction f
  const dist = (x, z, f = null, skip = 0, reach = 2) => {
    const cx = Math.floor(x / cell)
    const cz = Math.floor(z / cell)
    let best = Infinity
    for (let dx = -reach; dx <= reach; dx++)
      for (let dz = -reach; dz <= reach; dz++) {
        const list = grid.get(`${cx + dx},${cz + dz}`)
        if (!list) continue
        for (const i of list) {
          if (f !== null) {
            let along = Math.abs(track.cum[i] / L - f)
            along = Math.min(along, 1 - along) * L
            if (along < skip) continue
          }
          const p = track.pts[i]
          const d = Math.hypot(p[0] - x, p[1] - z)
          if (d < best) best = d
        }
      }
    return best
  }
  return { dist, cell, n }
}
