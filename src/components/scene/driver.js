// The driver: a separate model from the car. A helmet with a chin bar and visor, the neck, shoulders and chest in the team's
// overalls, upper arms and forearms with an elbow, gloves on the steering wheel, and the thighs. It is placed in the cockpit
// by makeCar (the car itself has no driver in it, so the car's cockpit can be checked empty). Everything is in the car's
// coordinates: x forward, y up, z sideways.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const shared = {}
function parts() {
  if (shared.geo) return shared
  shared.suit = new THREE.MeshStandardMaterial({ color: '#2b3a66', roughness: 0.85 })
  shared.glove = new THREE.MeshStandardMaterial({ color: '#17171c', roughness: 0.8 })
  shared.visor = new THREE.MeshStandardMaterial({ color: '#0b0f19', metalness: 0.95, roughness: 0.08 })
  const rb = (x, y, z, r) => new RoundedBoxGeometry(x, y, z, 4, r)
  shared.geo = {
    helmet: new THREE.SphereGeometry(0.17, 40, 28).scale(1.12, 1, 0.94), // a little longer than wide
    chin: new THREE.SphereGeometry(0.1, 24, 16).scale(1.05, 0.8, 1),
    visor: new THREE.SphereGeometry(0.176, 40, 14, -0.95, 1.9, 1.15, 0.5),
    neck: new THREE.CylinderGeometry(0.052, 0.062, 0.14, 14),
    chest: new THREE.SphereGeometry(1, 28, 20).scale(0.17, 0.24, 0.22),
    shoulder: new THREE.SphereGeometry(0.07, 18, 14),
    thigh: rb(0.5, 0.11, 0.15, 0.04),
    glove: rb(0.075, 0.1, 0.08, 0.035),
    upper: new THREE.CylinderGeometry(0.04, 0.034, 1, 12),
    fore: new THREE.CylinderGeometry(0.034, 0.027, 1, 12),
    elbow: new THREE.SphereGeometry(0.044, 14, 10),
  }
  for (const m of [shared.suit, shared.glove, shared.visor]) m.userData.shared = true
  for (const g of Object.values(shared.geo)) g.userData.shared = true
  return shared
}

const HELMET_AT = [0.28, 0.79, 0]
const shoulder = (s) => new THREE.Vector3(0.0, 0.7, s * 0.2)
const UP = new THREE.Vector3(0, 1, 0)

// stretch a unit-length cylinder between two points
function aim(mesh, a, b) {
  mesh.position.copy(a).add(b).multiplyScalar(0.5)
  mesh.scale.y = a.distanceTo(b)
  mesh.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize())
}

export function makeDriver(helmetMaterial) {
  const S = parts()
  const G = S.geo
  const d = new THREE.Group()
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.castShadow = true
    d.add(m)
    return m
  }
  const helmet = add(G.helmet, helmetMaterial, ...HELMET_AT)
  const chin = add(G.chin, helmetMaterial, HELMET_AT[0] + 0.1, HELMET_AT[1] - 0.09, 0)
  const visor = add(G.visor, S.visor, ...HELMET_AT)
  visor.rotation.set(0, Math.PI / 2, 0)
  visor.scale.set(1, 1, 1.1)
  add(G.neck, S.suit, 0.15, 0.68, 0).rotation.z = -0.7
  add(G.chest, S.suit, -0.08, 0.58, 0).rotation.z = 0.55 // lying back in the seat, mostly below the rim
  const hands = {}
  for (const s of [1, -1]) {
    const sh = shoulder(s)
    add(G.shoulder, S.suit, sh.x, sh.y, sh.z)
    add(G.thigh, S.suit, 0.3, 0.52, s * 0.12) // the legs stretch forward inside the tub
    hands[s] = { glove: add(G.glove, S.glove, 0.6, 0.68, s * 0.15), upper: add(G.upper, S.suit, 0, 0, 0), fore: add(G.fore, S.suit, 0, 0, 0), elbow: add(G.elbow, S.suit, 0, 0, 0) }
  }
  const e = new THREE.Vector3()
  // put a glove on the wheel's grip (a position in the car's coordinates); the arm bends at the elbow, which hangs low and out
  d.userData.setHands = (s, p) => {
    const h = hands[s]
    const sh = shoulder(s)
    h.glove.position.copy(p)
    e.copy(sh).add(p).multiplyScalar(0.5)
    e.y -= 0.03
    e.z += s * 0.04
    h.elbow.position.copy(e)
    aim(h.upper, sh, e)
    aim(h.fore, e, p)
  }
  d.userData.head = [helmet, chin, visor]
  return d
}
