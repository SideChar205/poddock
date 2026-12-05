// Lists the model's meshes with their world size (to find big flat ones). node tools/listMeshes.mjs
import fs from 'fs'
import * as THREE from 'three'
const T = { rotY: 0.68366, scale: 1.0111, x: -23.6, y: -10.65, z: 69.5 }
const b = fs.readFileSync('public/models/suzuka.glb')
const jl = b.readUInt32LE(12)
const j = JSON.parse(b.slice(20, 20 + jl).toString())
const bin = b.slice(20 + jl + 8)
const nodeM = (n) => { const m = new THREE.Matrix4(); if (n.matrix) m.fromArray(n.matrix); else m.compose(new THREE.Vector3(...(n.translation ?? [0, 0, 0])), new THREE.Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(n.scale ?? [1, 1, 1]))); return m }
const root = new THREE.Matrix4().compose(new THREE.Vector3(T.x, T.y, T.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, T.rotY, 0)), new THREE.Vector3(T.scale, T.scale, T.scale))
const out = []
const walk = (i, parent, path) => {
  const n = j.nodes[i]
  const m = parent.clone().multiply(nodeM(n))
  if (n.mesh !== undefined) {
    const bb = new THREE.Box3()
    let tri = 0
    let mat = ''
    for (const p of j.meshes[n.mesh].primitives) {
      const a = j.accessors[p.attributes.POSITION]
      const bv = j.bufferViews[a.bufferView]
      const st = bv.byteStride || 12
      const off = (bv.byteOffset || 0) + (a.byteOffset || 0)
      for (let k = 0; k < a.count; k++) bb.expandByPoint(new THREE.Vector3(bin.readFloatLE(off + k * st), bin.readFloatLE(off + k * st + 4), bin.readFloatLE(off + k * st + 8)).applyMatrix4(m))
      tri += j.accessors[p.indices]?.count / 3 || 0
      mat = j.materials?.[p.material]?.name ?? ''
    }
    out.push({ name: n.name, mat, tri, min: bb.min.toArray().map(Math.round), max: bb.max.toArray().map(Math.round) })
  }
  ;(n.children || []).forEach((c) => walk(c, m))
}
j.scenes[0].nodes.forEach((i) => walk(i, root))
out.sort((a, b) => (b.max[0] - b.min[0]) * (b.max[2] - b.min[2]) - (a.max[0] - a.min[0]) * (a.max[2] - a.min[2]))
for (const o of out.slice(0, 40)) console.log(o.name.padEnd(14), o.mat.padEnd(24), String(o.tri).padStart(7), 'x', o.min[0], o.max[0], 'y', o.min[1], o.max[1], 'z', o.min[2], o.max[2])
