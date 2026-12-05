// The driver's body: a rigged human model (public/models/racer.glb, Mixamo skeleton, CC-BY 4.0 by "AP 3d models": credit needed
// before this ships). LOCAL TEST ONLY like the car file: if the file is missing the code-built driver (f1driver.js) is used.
// The model is reworked into an F1 driver: its head (and motorcycle helmet) is cut off and replaced by an F1 helmet made in code,
// the red suit is recoloured to the team's colour, and each car's clone is posed in the F1 seat: torso reclined, legs straight
// forward with the feet a little above the hips, arms to the wheel. Posing works on the bones in world space (aim a bone at a
// point, two-bone IK for arms and legs), so it does not depend on how the file's bones are rotated.
// Everything is in the car's coordinates: x forward, y up, z sideways.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'

const HEIGHT = 1.75 // metres, standing
const TEXTURE = 1024

// the loader drops the colon from names, and the file numbers its bones (Hips_01): match "mixamorig6Hips_01" by the part in the middle
const bone = (root, name) => {
  const re = new RegExp('^mixamorig\\d*:?' + name + '(_\\d+)?$')
  let found = null
  root.traverse((o) => {
    if (!found && re.test(o.name)) found = o
  })
  return found
}
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _p = new THREE.Quaternion()

// turn `b` so that the line from it to `child` points along `dir` (world space)
function aim(b, child, dir) {
  b.updateWorldMatrix(true, true)
  b.getWorldPosition(_a)
  child.getWorldPosition(_b)
  _b.sub(_a).normalize()
  _q.setFromUnitVectors(_b, dir.clone().normalize())
  b.getWorldQuaternion(_p)
  _p.premultiply(_q)
  b.parent.getWorldQuaternion(_q)
  b.quaternion.copy(_q.invert().multiply(_p))
  b.updateWorldMatrix(false, true)
}

// two-bone IK: put `c` (hand/foot) at `target`, bending at `b` (elbow/knee) towards `pole`; all world space
function ik(a, b, c, target, pole) {
  const A = a.getWorldPosition(new THREE.Vector3())
  const l1 = A.distanceTo(b.getWorldPosition(new THREE.Vector3()))
  const l2 = b.getWorldPosition(new THREE.Vector3()).distanceTo(c.getWorldPosition(new THREE.Vector3()))
  const to = target.clone().sub(A)
  const d = Math.min(Math.max(to.length(), Math.abs(l1 - l2) + 1e-3), l1 + l2 - 1e-3)
  const u = to.normalize()
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(l1 * l1 - x * x, 0))
  const p = pole.clone().sub(u.clone().multiplyScalar(pole.dot(u))).normalize()
  const elbow = A.clone().addScaledVector(u, x).addScaledVector(p, h)
  aim(a, b, elbow.clone().sub(A))
  aim(b, c, target.clone().sub(b.getWorldPosition(new THREE.Vector3())))
}

// the suit texture (downscaled), and a copy recoloured to a team colour: the red parts take the team's colour, white and grey stay
let SOURCE = null // a canvas
const suitCache = new Map()
function suitTexture(hex) {
  if (suitCache.has(hex)) return suitCache.get(hex)
  const c = document.createElement('canvas')
  c.width = SOURCE.width
  c.height = SOURCE.height
  const g = c.getContext('2d')
  g.drawImage(SOURCE, 0, 0)
  const img = g.getImageData(0, 0, c.width, c.height)
  const t = new THREE.Color(hex).convertSRGBToLinear()
  const tr = Math.round(Math.pow(t.r, 1 / 2.2) * 255)
  const tg = Math.round(Math.pow(t.g, 1 / 2.2) * 255)
  const tb = Math.round(Math.pow(t.b, 1 / 2.2) * 255)
  const px = img.data
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i]
    const gg = px[i + 1]
    const b = px[i + 2]
    const w = Math.min(1, Math.max(0, (r - Math.max(gg, b)) / 255) * 2.4) // how red this pixel is
    if (w <= 0) continue
    const shade = Math.min(1.15, r / 235) // keep the cloth's shading
    px[i] = r + (Math.min(255, tr * shade) - r) * w
    px[i + 1] = gg + (Math.min(255, tg * shade) - gg) * w
    px[i + 2] = b + (Math.min(255, tb * shade) - b) * w
  }
  g.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(c)
  tex.flipY = false
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  suitCache.set(hex, tex)
  return tex
}

async function loadSuit(gltf) {
  const json = gltf.parser.json
  const def = json.materials?.find((m) => m.extensions?.KHR_materials_pbrSpecularGlossiness) ?? json.materials?.[0]
  const idx = def?.extensions?.KHR_materials_pbrSpecularGlossiness?.diffuseTexture?.index ?? def?.pbrMetallicRoughness?.baseColorTexture?.index
  if (idx === undefined) return
  const tex = await gltf.parser.getDependency('texture', idx)
  const img = tex.image
  const k = Math.min(1, TEXTURE / Math.max(img.width, img.height))
  SOURCE = document.createElement('canvas')
  SOURCE.width = Math.round(img.width * k)
  SOURCE.height = Math.round(img.height * k)
  SOURCE.getContext('2d').drawImage(img, 0, 0, SOURCE.width, SOURCE.height)
}

let GEOS = null // the body with and without its head
export async function buildRacer(url) {
  const gltf = await new GLTFLoader().loadAsync(url)
  await loadSuit(gltf)
  const scene = gltf.scene
  const mat = new THREE.MeshStandardMaterial({ color: '#b3202a', roughness: 0.75, metalness: 0 })
  scene.traverse((o) => {
    if (!o.isMesh) return
    o.material = mat
    o.frustumCulled = false
    o.castShadow = true
  })
  // the head (with its motorcycle helmet) is cut off: a copy of the body without it, for every car; an F1 helmet goes on instead
  scene.traverse((o) => {
    if (!o.isSkinnedMesh) return
    const g = o.geometry
    const isHead = o.skeleton.bones.map((b) => /Head(Top_End)?(_\d+)?$/.test(b.name))
    const si = g.attributes.skinIndex
    const sw = g.attributes.skinWeight
    const head = new Uint8Array(g.attributes.position.count)
    for (let v = 0; v < head.length; v++) {
      let best = 0
      for (let k = 1; k < 4; k++) if (sw.getComponent(v, k) > sw.getComponent(v, best)) best = k
      head[v] = isHead[si.getComponent(v, best)] ? 1 : 0
    }
    const src = g.index ? g.index.array : Array.from({ length: head.length }, (_, i) => i)
    const keep = []
    for (let t = 0; t < src.length; t += 3) if (!(head[src[t]] && head[src[t + 1]] && head[src[t + 2]])) keep.push(src[t], src[t + 1], src[t + 2])
    const geo = g.clone()
    geo.setIndex(keep)
    o.geometry = geo
  })
  const holder = new THREE.Group()
  holder.add(scene)
  holder.updateMatrixWorld(true)
  const w = (n) => bone(scene, n).getWorldPosition(new THREE.Vector3())
  // nose to +x: the way the feet point
  const f = w('LeftToeBase').sub(w('LeftFoot'))
  scene.rotation.y = Math.atan2(f.z, f.x)
  holder.updateMatrixWorld(true)
  const tall = w('HeadTop_End').y - Math.min(w('LeftFoot').y, w('RightFoot').y) + 0.09
  scene.scale.multiplyScalar(HEIGHT / tall)
  holder.updateMatrixWorld(true)
  scene.traverse((o) => {
    if (o.isBone) o.userData.rest = o.quaternion.toArray()
  })
  scene.userData.base = { pos: scene.position.toArray(), rot: scene.rotation.y }
  GEOS = true
  return holder
}

// a clone of the template for one car (the suit in `suit`), and the function that seats it. `at` is the steering wheel's centre.
// cfg: { back, height, lean } (the same seat settings as the code-built driver)
export function makeRacer(template, at, suit) {
  const holder = cloneSkinned(template)
  const scene = holder.children[0]
  scene.traverse((o) => {
    if (!o.isMesh) return
    o.material = o.material.clone()
    if (SOURCE) {
      o.material.map = suitTexture(suit)
      o.material.color.set('#ffffff')
    } else o.material.color.set(suit)
  })
  const B = {}
  for (const n of ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'HeadTop_End']) B[n] = bone(scene, n)
  for (const s of ['Left', 'Right']) for (const n of ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot']) B[s + n] = bone(scene, s + n)
  const local = (b) => holder.worldToLocal(b.getWorldPosition(new THREE.Vector3()))
  const world = (p) => holder.localToWorld(p.clone())
  const dirOf = (deg) => new THREE.Vector3(Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180), 0).transformDirection(holder.matrixWorld)
  const r = { holder, head: new THREE.Vector3() }
  const layout = (cfg, hipsAt) => {
    holder.updateWorldMatrix(true, true)
    scene.position.fromArray(scene.userData.base.pos)
    scene.rotation.y = scene.userData.base.rot
    holder.updateWorldMatrix(true, true)
    scene.traverse((o) => {
      if (o.isBone && o.userData.rest) o.quaternion.fromArray(o.userData.rest)
    })
    scene.updateMatrixWorld(true)
    // hips low in the seat, well behind the wheel
    const hips = hipsAt.clone()
    scene.position.add(hips.sub(local(B.Hips)))
    scene.updateMatrixWorld(true)
    const lean = cfg.lean
    aim(B.Hips, B.Spine, dirOf(lean - 8))
    aim(B.Spine, B.Spine1, dirOf(lean))
    aim(B.Spine1, B.Spine2, dirOf(lean))
    aim(B.Spine2, B.Neck, dirOf(lean))
    aim(B.Neck, B.Head, dirOf(Math.min(lean + 33, 75))) // the head is lifted to look ahead
    aim(B.Head, B.HeadTop_End, dirOf(78))
    for (const s of ['Left', 'Right']) {
      const side = Math.sign(local(B[s + 'Arm']).z) || 1 // which side of the car (the model's own left may be either)
      const hand = new THREE.Vector3(at.x - 0.01, at.y - 0.01, side * 0.14)
      ik(B[s + 'Arm'], B[s + 'ForeArm'], B[s + 'Hand'], world(hand), world(new THREE.Vector3(0, -1, side * 0.55)).sub(world(new THREE.Vector3())))
      const hip = local(B[s + 'UpLeg'])
      const foot = new THREE.Vector3(hip.x + 1.0, hip.y + 0.14, side * 0.07) // straight forward, the feet a little above the hips
      ik(B[s + 'UpLeg'], B[s + 'Leg'], B[s + 'Foot'], world(foot), world(new THREE.Vector3(0, 1, side * 0.15)).sub(world(new THREE.Vector3())))
    }
    r.head.copy(local(B.Head)).add(local(B.HeadTop_End)).multiplyScalar(0.5)
  }
  // seat the driver so that the middle of his head is at `target` (where the driver's eyes are): lay him out once, see where the
  // head lands, and move the hips by the difference
  r.pose = (cfg, target) => {
    const hips = new THREE.Vector3(at.x - 0.95, at.y - 0.52, 0)
    layout(cfg, hips)
    if (target) {
      hips.x += target.x - r.head.x - cfg.back
      hips.y += target.y - r.head.y + cfg.height
      layout(cfg, hips)
    }
  }
  return r
}
