import fs from 'fs'
import * as THREE from 'three'
import { trackById, trackGeometry } from './src/game/tracks.js'
import { pointAt, buildTrack } from './src/game/geometry.js'
const b = fs.readFileSync('public/models/suzuka.glb')
const jl = b.readUInt32LE(12)
const j = JSON.parse(b.slice(20, 20 + jl).toString())
const bin = b.slice(20 + jl + 8)
const nodeM = (n) => { const m = new THREE.Matrix4(); if (n.matrix) m.fromArray(n.matrix); else m.compose(new THREE.Vector3(...(n.translation ?? [0,0,0])), new THREE.Quaternion(...(n.rotation ?? [0,0,0,1])), new THREE.Vector3(...(n.scale ?? [1,1,1]))); return m }
const verts = []
const T = { rotY: 0.68366, scale: 1.0111, x: -23.6, y: -10.65, z: 69.5 }
const root = new THREE.Matrix4().compose(new THREE.Vector3(T.x, T.y, T.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, T.rotY, 0)), new THREE.Vector3(T.scale, T.scale, T.scale))
const walk = (i, parent) => {
  const n = j.nodes[i]; const m = parent.clone().multiply(nodeM(n))
  if (n.name === 'Object_121' || (n.mesh !== undefined && j.meshes[n.mesh].name === 'Object_121')) {
    for (const p of j.meshes[n.mesh].primitives) {
      const a = j.accessors[p.attributes.POSITION]; const bv = j.bufferViews[a.bufferView]; const st = bv.byteStride || 12
      const off = (bv.byteOffset || 0) + (a.byteOffset || 0)
      for (let k = 0; k < a.count; k++) { const v = new THREE.Vector3(bin.readFloatLE(off + k * st), bin.readFloatLE(off + k * st + 4), bin.readFloatLE(off + k * st + 8)).applyMatrix4(m); verts.push(v) }
    }
  }
  ;(n.children || []).forEach((c) => walk(c, m))
}
j.scenes[0].nodes.forEach((i) => walk(i, root))
console.error('road verts', verts.length)
const geo = trackGeometry(trackById('jp-1987'))
const p0 = pointAt(geo, 0)
const STEP = 6
// start: centre of the verts nearest the old start
let near = verts.filter((v) => Math.hypot(v.x - p0.x, v.z - p0.y) < 25)
let ymed = near.map(v=>v.y).sort((a,b)=>a-b)[near.length>>1]
near = near.filter(v=>Math.abs(v.y-ymed)<3)
let pos = { x: near.reduce((s,v)=>s+v.x,0)/near.length, z: near.reduce((s,v)=>s+v.z,0)/near.length, y: ymed }
let h = Math.atan2(p0.dy, p0.dx) // heading in x,z
const out = [pos]
let miss = 0, turn = 0
for (let it = 0; it < 4000; it++) {
  const tx = Math.cos(h), tz = Math.sin(h), nx = -tz, nz = tx
  let sp = 0, c = 0, ys = 0
  for (const v of verts) {
    const dx = v.x - pos.x, dz = v.z - pos.z
    if (Math.abs(dx) > 40 || Math.abs(dz) > 40) continue
    const al = dx * tx + dz * tz, pe = dx * nx + dz * nz
    if (al < -2 || al > STEP * 2 + 4 || Math.abs(pe) > 11 || Math.abs(v.y - pos.y) > 2.5) continue
    sp += pe; ys += v.y; c++
  }
  let off = 0
  if (c >= 4) { off = sp / c; pos.y += (ys / c - pos.y) * 0.5 } else miss++
  const nh = { x: pos.x + tx * STEP + nx * off * 0.6, z: pos.z + tz * STEP + nz * off * 0.6, y: pos.y }
  const newH = Math.atan2(nh.z - pos.z, nh.x - pos.x)
  let d = newH - h; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI
  h += d * 0.5
  pos = nh
  out.push(pos)
  if (it > 100 && Math.hypot(pos.x - out[0].x, pos.z - out[0].z) < STEP * 1.2) { console.error('closed after', it); break }
}
console.error('points', out.length, 'miss', miss)
fs.writeFileSync('_trace.json', JSON.stringify(out))
let xs = verts.map(v=>v.x), zs = verts.map(v=>v.z)
const x0=Math.min(...xs), z0=Math.min(...zs), sc = 1000/2000
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="700" style="background:#111">`
for (const v of verts) svg += `<circle cx="${(v.x-x0)*sc*1.6}" cy="${(v.z-z0)*sc*1.6}" r="1" fill="#556"/>`
svg += `<path d="${out.map((p,i)=>(i?'L':'M')+((p.x-x0)*sc*1.6)+' '+((p.z-z0)*sc*1.6)).join('')}" fill="none" stroke="#fb0" stroke-width="1.5"/></svg>`
fs.writeFileSync('public/_dbg.svg', svg)
