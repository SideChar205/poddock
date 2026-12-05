// Draws named meshes of public/models/melbourne.glb from above as a PNG (to find which one is the road): node tools/rasterMesh.mjs Object_99,Object_23 out.png
import fs from 'fs'
import zlib from 'zlib'
import * as THREE from 'three'
const NAMES = process.argv[2].split(',')
const out = process.argv[3]
const b = fs.readFileSync('public/models/melbourne.glb'); const jl = b.readUInt32LE(12); const j = JSON.parse(b.slice(20, 20 + jl).toString()); const bin = b.slice(20 + jl + 8)
const nodeM = (n) => { const m = new THREE.Matrix4(); if (n.matrix) m.fromArray(n.matrix); else m.compose(new THREE.Vector3(...(n.translation ?? [0, 0, 0])), new THREE.Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(n.scale ?? [1, 1, 1]))); return m }
const tris = []; const col = []
const walk = (i, parent) => { const n = j.nodes[i]; const m = parent.clone().multiply(nodeM(n))
  if (NAMES.includes(n.name) && n.mesh !== undefined) for (const p of j.meshes[n.mesh].primitives) {
    const A = j.accessors[p.attributes.POSITION], I = j.accessors[p.indices]; const bv = j.bufferViews[A.bufferView]; const st = bv.byteStride || 12; const o0 = (bv.byteOffset || 0) + (A.byteOffset || 0)
    const ib = j.bufferViews[I.bufferView]; const io = (ib.byteOffset || 0) + (I.byteOffset || 0)
    const idx = (k) => I.componentType === 5125 ? bin.readUInt32LE(io + k * 4) : bin.readUInt16LE(io + k * 2)
    const pos = (k) => new THREE.Vector3(bin.readFloatLE(o0 + k * st), bin.readFloatLE(o0 + k * st + 4), bin.readFloatLE(o0 + k * st + 8)).applyMatrix4(m)
    for (let k = 0; k < I.count; k += 3) { tris.push([pos(idx(k)), pos(idx(k + 1)), pos(idx(k + 2))]); col.push(NAMES.indexOf(n.name)) }
  }
  ;(n.children || []).forEach((c) => walk(c, m)) }
j.scenes[0].nodes.forEach((i) => walk(i, new THREE.Matrix4()))
let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9
for (const t of tris) for (const v of t) { x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z) }
const W = 1000, S = W / Math.max(x1 - x0, z1 - z0), H = Math.ceil((z1 - z0) * S)
const PAL = [[255,60,60],[60,255,60],[80,120,255],[255,255,0],[255,0,255],[0,255,255],[255,160,0],[160,80,255],[255,255,255],[120,255,160],[255,120,160],[160,160,160]]
const img = Buffer.alloc(W * H * 3, 0)
for (let ti = 0; ti < tris.length; ti++) { const t = tris[ti]; const C = PAL[col[ti] % PAL.length]; const P = t.map((v) => [(v.x - x0) * S, (v.z - z0) * S]); const mnx = Math.max(0, Math.floor(Math.min(...P.map((p) => p[0])))), mxx = Math.min(W - 1, Math.ceil(Math.max(...P.map((p) => p[0])))), mny = Math.max(0, Math.floor(Math.min(...P.map((p) => p[1])))), mxy = Math.min(H - 1, Math.ceil(Math.max(...P.map((p) => p[1]))))
  const [a, b2, c] = P; const d = (b2[1] - c[1]) * (a[0] - c[0]) + (c[0] - b2[0]) * (a[1] - c[1]); if (Math.abs(d) < 1e-9) continue
  for (let y = mny; y <= mxy; y++) for (let x = mnx; x <= mxx; x++) { const u = ((b2[1] - c[1]) * (x - c[0]) + (c[0] - b2[0]) * (y - c[1])) / d, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d; if (u >= 0 && v >= 0 && u + v <= 1) { img[(y * W + x) * 3] = C[0]; img[(y * W + x) * 3 + 1] = C[1]; img[(y * W + x) * 3 + 2] = C[2] } } }
const raw = Buffer.alloc((W * 3 + 1) * H); for (let y = 0; y < H; y++) { raw[y * (W * 3 + 1)] = 0; img.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, y * W * 3 + W * 3) }
const crc = (buf) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } let r = 0xffffffff; for (const x of buf) r = t[(r ^ x) & 255] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0 }
const chunk = (ty, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(ty), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]) }
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2
fs.writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]))
console.log(tris.length, 'tris', [x0, x1, z0, z1].map(Math.round))
