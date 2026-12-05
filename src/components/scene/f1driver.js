// An original F1 driver, built from smooth shapes (no model file): seated the way a real driver sits in a modern car.
// Real seating (checked against photos of drivers in cars), which the numbers below follow (a 1.75 m driver, metres, the car's coordinates: x forward, y up, z sideways):
//  - the driver lies back in the seat: the torso is reclined about 25-30 degrees above horizontal, the hips sit low and well behind
//    the steering wheel, so the shoulders are about half a metre from the wheel's centre and the arms stay a little bent;
//  - the head is lifted forward off the headrest to look ahead, the helmet's top about level with the cockpit rim, its visor just
//    behind the halo's front strut;
//  - the thighs rise gently to knees that sit under the dash, the shins run forward and slightly down to the pedals, the feet
//    out of sight under the steering column;
//  - both hands hold the wheel's grips at its left and right edges, the elbows bent down and slightly out.
// `at` is the steering wheel's centre in the car; the body is placed from it. It is rebuilt whenever driverCfg changes.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export const driverCfg = { back: 0, height: 0, lean: 33 } // the seat: further back (m), higher (m), how far the torso is reclined (degrees)

const UP = new THREE.Vector3(0, 1, 0)
const geo = {} // shared geometries (every car's driver uses the same ones)
const unit = () => (geo.sphere ??= new THREE.SphereGeometry(1, 28, 20))
const tube = (r0, r1) => (geo[`t${r0}_${r1}`] ??= new THREE.CylinderGeometry(r1, r0, 1, 14, 1))
const shell = () => (geo.helmet ??= new THREE.SphereGeometry(0.17, 40, 28).scale(1.12, 1, 0.94))
const visorGeo = () => (geo.visor ??= new THREE.SphereGeometry(0.178, 40, 14, Math.PI - 0.95, 1.9, 1.15, 0.5).scale(1.12, 1, 0.94))
const chinGeo = () => (geo.chin ??= new THREE.SphereGeometry(0.1, 24, 16).scale(1.05, 0.8, 1))
const stripeGeo = (front) => (geo[front ? 'stripeF' : 'stripeR'] ??= new THREE.SphereGeometry(0.1725, 24, 12, (front ? Math.PI : 0) - 0.13, 0.26, 0, 1.25).scale(1.12, 1, 0.94))
const finger = () => (geo.finger ??= new THREE.CapsuleGeometry(0.014, 0.03, 4, 8))
const bootGeo = () => (geo.boot ??= new RoundedBoxGeometry(0.3, 0.1, 0.11, 3, 0.04))

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z)

// An F1 helmet made in code, facing +x and centred on its own middle: shell, a stripe over the top, chin bar and a dark visor.
export function buildHelmet({ helmet, stripe }) {
  const g = new THREE.Group()
  const mats = {
    shell: new THREE.MeshStandardMaterial({ color: helmet, roughness: 0.22, metalness: 0.25 }),
    stripe: new THREE.MeshStandardMaterial({ color: stripe, roughness: 0.25, metalness: 0.2 }),
    visor: new THREE.MeshStandardMaterial({ color: '#0b0f19', metalness: 0.95, roughness: 0.06 }),
  }
  const part = (geometry, m, pos, sc) => {
    const mesh = new THREE.Mesh(geometry, m)
    if (pos) mesh.position.copy(pos)
    mesh.scale.setScalar(sc)
    mesh.castShadow = true
    g.add(mesh)
  }
  part(shell(), mats.shell, null, 0.92)
  part(stripeGeo(false), mats.stripe, null, 0.92)
  part(stripeGeo(true), mats.stripe, null, 0.92)
  part(chinGeo(), mats.shell, V(0.095, -0.075), 0.92)
  part(visorGeo(), mats.visor, null, 0.935)
  g.rotation.z = -0.12
  return g
}

// headTarget: where the helmet's middle goes (the body is fitted under it, so the head is where the driver's eyes are)
export function buildDriver(at, { suit, helmet }, cfg = driverCfg, headTarget = null) {
  const d = new THREE.Group()
  const mats = {
    suit: new THREE.MeshStandardMaterial({ color: suit, roughness: 0.8 }),
    helmet: new THREE.MeshStandardMaterial({ color: helmet, roughness: 0.22, metalness: 0.25 }),
    visor: new THREE.MeshStandardMaterial({ color: '#0b0f19', metalness: 0.95, roughness: 0.06 }),
    glove: new THREE.MeshStandardMaterial({ color: '#15151a', roughness: 0.75 }),
    boot: new THREE.MeshStandardMaterial({ color: '#1b1b21', roughness: 0.7 }),
    strap: new THREE.MeshStandardMaterial({ color: '#23262d', roughness: 0.6 }),
    stripe: new THREE.MeshStandardMaterial({ color: suit, roughness: 0.25, metalness: 0.2 }),
  }
  const head = [] // the helmet's parts (hidden for the driver's-eye view)
  const add = (g, m, pos, scale, rot) => {
    const mesh = new THREE.Mesh(g, m)
    mesh.position.copy(pos)
    if (scale) mesh.scale.copy(scale)
    if (rot) mesh.rotation.set(...rot)
    mesh.castShadow = true
    d.add(mesh)
    return mesh
  }
  // a limb between two joints: a tapered tube, with a round joint at the far end
  const limb = (a, b, r0, r1, m = mats.suit) => {
    const dir = b.clone().sub(a)
    const mesh = add(tube(r0, r1), m, a.clone().add(b).multiplyScalar(0.5), V(1, dir.length(), 1))
    mesh.quaternion.setFromUnitVectors(UP, dir.normalize())
    add(unit(), m, b, V(r1, r1, r1))
  }
  // two bones from `a` to `c` bending towards `pole`: where the middle joint (elbow / knee) goes
  const bend = (a, c, l1, l2, pole) => {
    const to = c.clone().sub(a)
    const dist = Math.min(Math.max(to.length(), Math.abs(l1 - l2) + 1e-3), l1 + l2 - 1e-3)
    const u = to.normalize()
    const x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist)
    const h = Math.sqrt(Math.max(l1 * l1 - x * x, 0))
    const p = pole.clone().sub(u.clone().multiplyScalar(pole.dot(u))).normalize()
    return a.clone().addScaledVector(u, x).addScaledVector(p, h)
  }

  // ---- the body's frame: hips, and the torso's direction
  const th = (cfg.lean * Math.PI) / 180
  const T = V(Math.cos(th), Math.sin(th)) // along the spine, up and forward
  const N = V(-Math.sin(th), Math.cos(th)) // out of the chest
  const lift = (62 * Math.PI) / 180 // the head is lifted to look ahead
  const eyeD = V(Math.cos(lift), Math.sin(lift))
  // the middle of the hips: under the head when there is a target (neck 0.14 up the head's direction, 0.58 along the spine)
  const H = headTarget
    ? V(headTarget.x - 0.03 - eyeD.x * 0.14, headTarget.y - 0.04 - eyeD.y * 0.14).addScaledVector(T, -0.58).add(V(-cfg.back, cfg.height))
    : V(at.x - 0.95 - cfg.back, at.y - 0.52 + cfg.height)

  // pelvis and torso (ellipsoids along the spine), neck, shoulders
  add(unit(), mats.suit, H.clone().addScaledVector(T, 0.04), V(0.17, 0.12, 0.18), [0, 0, th])
  add(unit(), mats.suit, H.clone().addScaledVector(T, 0.33), V(0.31, 0.125, 0.19), [0, 0, th])
  const base = H.clone().addScaledVector(T, 0.58) // the base of the neck
  const nod = (62 * Math.PI) / 180 // the head is lifted to look ahead
  const eyeDir = V(Math.cos(nod), Math.sin(nod))
  const headAt = base.clone().addScaledVector(eyeDir, 0.14)
  limb(base.clone().addScaledVector(T, -0.04), headAt.clone().addScaledVector(eyeDir, -0.04), 0.058, 0.052)

  // ---- helmet (slightly nose-down), centred on the head
  const hg = buildHelmet({ helmet, stripe: suit })
  hg.position.copy(headAt).add(V(0.03, 0.04))
  d.add(hg)
  head.push(hg)

  for (const s of [1, -1]) {
    // arms: shoulder -> elbow -> glove on the wheel's grip
    const shoulder = base.clone().addScaledVector(T, -0.07).add(V(0, 0, s * 0.2))
    const hand = V(at.x - 0.01, at.y - 0.01, s * 0.14)
    const elbow = bend(shoulder, hand, 0.31, 0.27, V(0, -1, s * 0.55))
    add(unit(), mats.suit, shoulder, V(0.075, 0.075, 0.075))
    limb(shoulder, elbow, 0.052, 0.043)
    limb(elbow, hand, 0.043, 0.032)
    add(unit(), mats.glove, hand, V(0.05, 0.05, 0.045))
    // fingers wrapped round the grip, and the thumb
    for (let i = 0; i < 4; i++) add(finger(), mats.glove, hand.clone().add(V(0.02 + i * 0.002, 0.012 - i * 0.017, s * (0.03 + (i === 1 || i === 2 ? 0.004 : 0)))), null, [0, 0, 0.3])
    add(finger(), mats.glove, hand.clone().add(V(-0.03, 0.03, s * -0.012)), null, [0, 0, -0.9])
    // the harness: a belt from each shoulder down to the hips
    const top = base.clone().addScaledVector(T, -0.12).addScaledVector(N, 0.1).add(V(0, 0, s * 0.1))
    const low = H.clone().addScaledVector(T, 0.08).addScaledVector(N, 0.125).add(V(0, 0, s * 0.07))
    limb(top, low, 0.016, 0.016, mats.strap)

    // legs: hip -> knee (under the dash) -> ankle -> boot on the pedal
    const hip = H.clone().add(V(0.02, 0.0, s * 0.1))
    const ankle = V(hip.x + 0.9, hip.y + 0.14, s * 0.065) // the feet sit a little higher than the hips
    const knee = bend(hip, ankle, 0.46, 0.43, V(0.0, 1, s * 0.12))
    limb(hip, knee, 0.085, 0.06)
    limb(knee, ankle, 0.06, 0.042)
    add(bootGeo(), mats.boot, ankle.clone().add(V(0.09, -0.01)), null, [0, 0, 0.05])
  }
  // the lap belt across the hips
  limb(H.clone().addScaledVector(T, 0.08).addScaledVector(N, 0.125).add(V(0, 0, -0.17)), H.clone().addScaledVector(T, 0.08).addScaledVector(N, 0.125).add(V(0, 0, 0.17)), 0.016, 0.016, mats.strap)
  d.userData.head = head
  return d
}
