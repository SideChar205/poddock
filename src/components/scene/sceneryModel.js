// Scenery for a circuit from a 3D model file (LOCAL TEST ONLY: the file is in public/models/, which is not in git).
// Used by "Suzuka (version 2)": public/models/suzuka.glb, "Suzuka Circuit 2001 layout" by Dave Bored on Sketchfab, licensed
// CC-BY 4.0 (https://creativecommons.org/licenses/by/4.0/). CREDIT NEEDED before this ships: author, title, link and licence.
// The model is set on the circuit with the transform worked out by matching its road to our track (see tracks.js, `v2`); the
// code-built ground, trees, stands and hills of the circuit are hidden while it is on. If the file is missing nothing changes.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

// everything buildWorld made (road, kerbs, walls, pits, ground, trees, stands): the circuit is the model's, so none of it is shown.
// Only the sky and the lights stay.
// The pits stay (the cars still come in for their stops): the lane and walls are ribbons that already follow the road's height; the
// garages, boxes and crew are single objects, so they are lifted to the road's height at the start line.
export function sceneryOf(scene, before, keep, pits = [], lift = 0) {
  for (const o of pits) if (o.position.lengthSq() > 0) o.position.y += lift
  return scene.children.slice(before).filter((o) => !o.isLight && o !== keep && !pits.includes(o))
}

// Is a point on the road? Built from the model's own road meshes (their names are in `names`): every triangle goes in a grid of 20 m
// cells, and a point is on the road when a triangle lies under it within `tol` metres of its height (a bridge crossing over is another height).
// Returns (x, y, z) => boolean.
function roadTest(root, names, CELL = 20, tol = 2) {
  root.updateMatrixWorld(true)
  const tris = [] // 9 numbers each: ax, ay, az, bx, by, bz, cx, cy, cz
  const grid = new Map()
  const v = new THREE.Vector3()
  root.traverse((o) => {
    if (!o.isMesh || !names.includes(o.name)) return
    const pos = o.geometry.attributes.position
    const idx = o.geometry.index
    const w = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld)
      w[i * 3] = v.x
      w[i * 3 + 1] = v.y
      w[i * 3 + 2] = v.z
    }
    const n = idx ? idx.count : pos.count
    for (let k = 0; k < n; k += 3) {
      const a = idx ? idx.getX(k) : k, b = idx ? idx.getX(k + 1) : k + 1, c = idx ? idx.getX(k + 2) : k + 2
      const t = tris.length / 9
      tris.push(w[a * 3], w[a * 3 + 1], w[a * 3 + 2], w[b * 3], w[b * 3 + 1], w[b * 3 + 2], w[c * 3], w[c * 3 + 1], w[c * 3 + 2])
      const x0 = Math.min(w[a * 3], w[b * 3], w[c * 3]), x1 = Math.max(w[a * 3], w[b * 3], w[c * 3])
      const z0 = Math.min(w[a * 3 + 2], w[b * 3 + 2], w[c * 3 + 2]), z1 = Math.max(w[a * 3 + 2], w[b * 3 + 2], w[c * 3 + 2])
      for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
        const key = cx + ',' + cz
        const list = grid.get(key)
        if (list) list.push(t)
        else grid.set(key, [t])
      }
    }
  })
  return (x, y, z) => {
    for (const t of grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) ?? []) {
      const i = t * 9
      const ax = tris[i], ay = tris[i + 1], az = tris[i + 2], bx = tris[i + 3], by = tris[i + 4], bz = tris[i + 5], cx = tris[i + 6], cy = tris[i + 7], cz = tris[i + 8]
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
      if (Math.abs(d) < 1e-9) continue
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d
      const q = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d
      if (u < 0 || q < 0 || u + q > 1) continue
      if (Math.abs(u * ay + q * by + (1 - u - q) * cy - y) < tol) return true
    }
    return false
  }
}

export async function addScenery(scene, cfg, hideList) {
  for (const o of hideList) o.visible = false // right away, so the old scenery never shows while the model loads
  try {
    const gltf = await new GLTFLoader().loadAsync(cfg.url)
    const root = gltf.scene
    root.rotation.y = cfg.rotY
    root.scale.setScalar(cfg.scale)
    root.position.set(cfg.x, cfg.y, cfg.z)
    root.traverse((o) => {
      if (!o.isMesh) return
      o.receiveShadow = true
      o.castShadow = false
      o.matrixAutoUpdate = false
      o.updateMatrix()
      // the model's base layer ('Object_4', its first mesh) is a glossy material that mirrors the sky, so wherever the grass above it has a gap
      // (beside the pit lane) it showed up as a sky-blue hole: make it matte earth
      // the road and its surroundings are exported fairly glossy (roughness 0.2 to 0.3), so at a low angle they mirror the sky: whole stretches
      // of tarmac beside the pit lane turned flat sky-blue. Matte them (metal parts are left alone).
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {        if (m.roughness !== undefined && (m.metalness ?? 0) < 0.5) {
          m.roughness = Math.max(m.roughness, 0.9)
          if (m.specularIntensity !== undefined) m.specularIntensity = Math.min(m.specularIntensity, 0.3)
          m.envMapIntensity = Math.min(m.envMapIntensity ?? 1, 0.3)
        }
      }
      if (o.name === 'Object_4') o.material = new THREE.MeshStandardMaterial({ color: '#6f7a58', roughness: 1, metalness: 0, envMapIntensity: 0 })
    })
    // (no road-gap patching: the model is shown exactly as it was made)
    scene.add(root)
    if (cfg.road) {
      root.userData.onRoad = roadTest(root, cfg.road)
      // anything solid at all (every piece that is not see-through): where the road's holes end
      const solid = []
      root.traverse((o) => { if (o.isMesh && !(Array.isArray(o.material) ? o.material : [o.material]).some((m) => m.transparent)) solid.push(o.name) })
      root.userData.onSolid = roadTest(root, solid, 20, 8) // 8 m either way: a bank or a cutting still counts as ground
    }
    return root
  } catch {
    for (const o of hideList) o.visible = true
    return null
  }
}

// The road's height table was traced from the model, but smoothed, so the car sat up to 0.4 m above (or below) the model's real surface.
// Once the model is loaded, look straight down at every table point (against the model's own road pieces) and put the table on the
// real surface. Where a bridge crosses, the surface nearest the old height is taken. Works for any model circuit. `at(f)` gives {x, z}.
export function snapHeights(root, names, table, at) {
  if (!root || !table?.length) return
  const roads = []
  root.traverse((o) => { if (o.isMesh && names.includes(o.name)) roads.push(o) })
  const ray = new THREE.Raycaster()
  const down = new THREE.Vector3(0, -1, 0)
  const from = new THREE.Vector3()
  const n = table.length
  const top = Math.max(...table) + 10
  const found = new Array(n).fill(null)
  for (let i = 0; i < n; i++) {
    const p = at(i / n)
    ray.set(from.set(p.x, top, p.z), down)
    let best = null
    for (const h of ray.intersectObjects(roads, false)) if (best === null || Math.abs(h.point.y - table[i]) < Math.abs(best - table[i])) best = h.point.y
    if (best !== null && Math.abs(best - table[i]) < 2.5) found[i] = best
  }
  const out = table.slice()
  for (let i = 0; i < n; i++) if (found[i] !== null) out[i] = found[i]
  for (let pass = 0; pass < 2; pass++) { // a little smoothing: the car must not twitch over seams in the model
    const c = out.slice()
    for (let i = 0; i < n; i++) out[i] = (c[(i + n - 1) % n] + 2 * c[i] + c[(i + 1) % n]) / 4
  }
  for (let i = 0; i < n; i++) table[i] = out[i]
}
