// The official safety car: the Mercedes-AMG GT 63 PRO 4MATIC+ (the four-door AMG GT coupe), built from code like the race
// cars: silver, a long bonnet and a fastback roof, the light bar on the roof, "SAFETY CAR" on the doors and the boot lid.
// It faces +x (the same as the race cars) and sits on the ground.
import * as THREE from 'three'

function decal(text, w, h, bg = null) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = Math.round((512 * h) / w)
  const x = c.getContext('2d')
  if (bg) {
    x.fillStyle = bg
    x.fillRect(0, 0, c.width, c.height)
  }
  x.fillStyle = '#16a34a'
  x.font = `900 ${Math.round(c.height * 0.62)}px sans-serif`
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.fillText(text, c.width / 2, c.height / 2 + 2)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function buildSafetyCar() {
  const g = new THREE.Group()
  const paint = new THREE.MeshStandardMaterial({ color: '#c9ced6', roughness: 0.22, metalness: 0.75 })
  const glass = new THREE.MeshStandardMaterial({ color: '#10161d', roughness: 0.08, metalness: 0.9 })
  const black = new THREE.MeshStandardMaterial({ color: '#0c0d10', roughness: 0.6, metalness: 0.3 })
  const add = (geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.castShadow = true
    m.receiveShadow = true
    g.add(m)
    return m
  }

  // the body: the side view of a four-door coupe (x forward, y up), pushed out across the car's width
  const s = new THREE.Shape()
  s.moveTo(-2.45, 0.28)
  s.lineTo(-2.5, 0.78)
  s.lineTo(-2.3, 0.98) // the boot lid
  s.lineTo(-1.75, 1.04)
  s.lineTo(-1.1, 1.36) // the fastback roofline
  s.lineTo(0.2, 1.43)
  s.lineTo(0.95, 1.0) // the windscreen
  s.lineTo(1.7, 0.92) // the long bonnet
  s.lineTo(2.4, 0.74)
  s.lineTo(2.52, 0.5)
  s.lineTo(2.4, 0.28)
  s.lineTo(-2.45, 0.28)
  const bodyGeo = new THREE.ExtrudeGeometry(s, { depth: 1.8, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 3, curveSegments: 6 })
  bodyGeo.translate(0, 0, -0.9)
  add(bodyGeo, paint)
  // the side skirts and the black lower valance
  add(new THREE.BoxGeometry(4.5, 0.12, 1.96), black, 0, 0.26, 0)
  add(new THREE.BoxGeometry(0.1, 0.16, 1.7), black, 2.5, 0.3, 0)
  // glass: a band round the cabin (windscreen, doors, rear)
  add(new THREE.BoxGeometry(2.05, 0.3, 1.74), glass, -0.5, 1.15, 0)
  const screen = add(new THREE.BoxGeometry(0.04, 0.4, 1.56), glass, 0.62, 1.2, 0)
  screen.rotation.z = -0.82
  const back = add(new THREE.BoxGeometry(0.04, 0.3, 1.5), glass, -1.58, 1.2, 0)
  back.rotation.z = 0.95
  // a little spoiler on the boot lid
  add(new THREE.BoxGeometry(0.28, 0.04, 1.5), black, -2.42, 1.03, 0)
  // grille, headlights, tail lights, the wing mirrors
  add(new THREE.BoxGeometry(0.05, 0.14, 0.9), black, 2.6, 0.52, 0)
  const lamp = new THREE.MeshBasicMaterial({ color: '#f8fafc' })
  const tail = new THREE.MeshBasicMaterial({ color: '#dc2626' })
  for (const z of [-1, 1]) {
    add(new THREE.BoxGeometry(0.06, 0.07, 0.4), lamp, 2.55, 0.68, z * 0.62)
    add(new THREE.BoxGeometry(0.06, 0.07, 0.5), tail, -2.55, 0.8, z * 0.65)
    add(new THREE.BoxGeometry(0.2, 0.1, 0.12), paint, 0.9, 1.02, z * 1.0)
  }
  // the wheels
  const tyre = new THREE.CylinderGeometry(0.37, 0.37, 0.3, 28)
  const rimGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.31, 12)
  const rimMat = new THREE.MeshStandardMaterial({ color: '#2b2e35', roughness: 0.3, metalness: 0.9 })
  const rubber = new THREE.MeshStandardMaterial({ color: '#0b0b0d', roughness: 0.9 })
  for (const x of [-1.5, 1.55])
    for (const z of [-1, 1]) {
      add(tyre, rubber, x, 0.37, z * 0.86).rotation.x = Math.PI / 2
      add(rimGeo, rimMat, x, 0.37, z * 0.86).rotation.x = Math.PI / 2
    }
  // "SAFETY CAR" on both doors and the boot lid
  const doorTex = decal('SAFETY CAR', 2.0, 0.26)
  for (const z of [-1, 1]) {
    const d = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.2), new THREE.MeshBasicMaterial({ map: doorTex, transparent: true }))
    d.position.set(-0.15, 0.72, z * 0.99)
    d.rotation.y = z > 0 ? 0 : Math.PI
    g.add(d)
  }
  const lidTex = decal('SAFETY CAR', 1.5, 0.22)
  const lid = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.16), new THREE.MeshBasicMaterial({ map: lidTex, transparent: true }))
  lid.position.set(-2.0, 1.035, 0)
  lid.rotation.x = -Math.PI / 2
  lid.rotation.z = Math.PI / 2
  g.add(lid)

  // the light bar on the roof: amber, flashing in turns (green means "go past me", unused here)
  add(new THREE.BoxGeometry(0.5, 0.06, 1.3), black, 0, 1.47, 0)
  const lights = []
  for (const side of [-1, 1]) {
    const mat = new THREE.MeshBasicMaterial({ color: '#f59e0b' })
    for (const x of [-0.14, 0.14]) {
      const l = add(new THREE.BoxGeometry(0.16, 0.08, 0.5), mat, x, 1.54, side * 0.33)
      l.castShadow = false
      lights.push({ mat, side })
    }
  }
  const glow = new THREE.PointLight('#f59e0b', 0, 14)
  glow.position.set(0, 2.1, 0)
  g.add(glow)
  g.userData.blink = (t) => {
    const phase = Math.floor(t * 5) % 2
    for (const l of lights) l.mat.color.set(l.side === (phase ? 1 : -1) ? '#ffd166' : '#5b3a05')
    glow.intensity = phase ? 8 : 3
  }
  g.visible = false
  return g
}
